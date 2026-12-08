import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Button,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Crypto from 'expo-crypto';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { AppColors } from '../config';
import { cancelarReserva, getMisReservas, mensajeDeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import {
  loadOfflineReservations,
  saveOfflineReservations,
} from '../storage/offlineReservationsCache';
import { formatearPolitica, puedeCancelar, ReservaHistorial } from '../types';
import type { RootStackParamList } from '../navigation/AppNavigator';

type Props = NativeStackScreenProps<RootStackParamList, 'MisReservas'>;

function esEstadoFinal(status?: string): boolean {
  const s = (status || '').toUpperCase();
  return (
    s === 'CANCELLED' ||
    s === 'CANCELADA' ||
    s === 'CHECKED_IN' ||
    s === 'CONFIRMADO_ASISTIDO' ||
    s === 'CONFIRMED_ATTENDED' ||
    s === 'COMPLETED' ||
    s === 'CHECKED_OUT'
  );
}

export default function MisReservasScreen({ navigation }: Props) {
  const { usuario, token, cargandoSesion, cerrarSesion } = useAuth();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [reservas, setReservas] = useState<ReservaHistorial[]>([]);
  const [cargando, setCargando] = useState(true);
  const [refrescando, setRefrescando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [offlineSavedAt, setOfflineSavedAt] = useState<string | null>(null);
  const [cancelandoId, setCancelandoId] = useState<string | null>(null);

  // Evita rebote de estado si un sondeo previo llega después de cancelar (§6.C)
  const epochRef = useRef(0);

  const cargar = useCallback(
    async (silencioso = false) => {
      if (!token || !usuario) {
        setReservas([]);
        setOfflineSavedAt(null);
        setCargando(false);
        return;
      }
      const miEpoch = epochRef.current;
      try {
        const lista = await getMisReservas();
        if (miEpoch !== epochRef.current) return; // respuesta obsoleta descartada
        setReservas(lista);
        setOfflineSavedAt(null);
        setError(null);
        await saveOfflineReservations(usuario.usuarioId, lista);
      } catch (e) {
        if (miEpoch !== epochRef.current) return;
        const cached = await loadOfflineReservations(usuario.usuarioId);
        if (miEpoch !== epochRef.current) return;
        if (cached && cached.reservas.length > 0) {
          setReservas(cached.reservas);
          setOfflineSavedAt(cached.savedAt);
          setError(null);
        } else if (!silencioso) {
          setError(mensajeDeError(e));
        }
      } finally {
        if (miEpoch === epochRef.current) {
          setCargando(false);
        }
      }
    },
    [token, usuario],
  );

  useEffect(() => {
    void cargar();
    if (!token) return;
    const id = setInterval(() => {
      void cargar(true);
    }, 15_000);
    return () => clearInterval(id);
  }, [cargar, token]);

  const onRefresh = useCallback(async () => {
    setRefrescando(true);
    epochRef.current += 1;
    try {
      await cargar();
    } finally {
      setRefrescando(false);
    }
  }, [cargar]);

  function solicitarCancelacion(item: ReservaHistorial) {
    Alert.alert(
      'Cancelar reserva',
      `¿Deseas cancelar la reserva ${item.locator} en ${item.alojamiento_titulo}?`,
      [
        { text: 'No', style: 'cancel' },
        {
          text: 'Sí, cancelar',
          style: 'destructive',
          onPress: () => void ejecutarCancelacion(item),
        },
      ],
    );
  }

  async function ejecutarCancelacion(item: ReservaHistorial) {
    if (cancelandoId) return;
    setCancelandoId(item.order_id);
    epochRef.current += 1;
    try {
      await cancelarReserva(item.order_id, Crypto.randomUUID());
      setReservas((prev) =>
        prev.map((r) => (r.order_id === item.order_id ? { ...r, status: 'CANCELLED' } : r)),
      );
      await cargar();
    } catch (e) {
      Alert.alert('No se pudo cancelar', mensajeDeError(e));
    } finally {
      setCancelandoId(null);
    }
  }

  if (cargandoSesion) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!token || !usuario) {
    return (
      <View style={styles.center}>
        <Text style={styles.emptyTitle}>Inicia sesión para ver tus reservas</Text>
        <Text style={styles.emptySub}>
          Tus reservas vinculadas a tu correo y sus códigos QR aparecerán aquí.
        </Text>
        <Pressable style={styles.authBtn} onPress={() => void cerrarSesion()}>
          <Text style={styles.authBtnText}>Iniciar Sesión / Registrarse</Text>
        </Pressable>
      </View>
    );
  }

  if (cargando && reservas.length === 0) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={styles.userBar}>
        <Text style={styles.userText} numberOfLines={1}>
          {usuario.nombre} {usuario.apellido} ({usuario.correo})
        </Text>
        <Pressable onPress={() => void cerrarSesion()}>
          <Text style={styles.logoutText}>Salir</Text>
        </Pressable>
      </View>

      {offlineSavedAt ? (
        <View style={styles.offlineBanner}>
          <Text style={styles.offlineBannerText}>
            Modo sin conexión · Mostrando vouchers guardados ({offlineSavedAt.slice(0, 16).replace('T', ' ')})
          </Text>
        </View>
      ) : null}

      <FlatList
        data={reservas}
        keyExtractor={(item) => item.order_id}
        contentContainerStyle={
          reservas.length === 0 ? { flexGrow: 1, padding: 16 } : { padding: 14, gap: 12 }
        }
        refreshControl={
          <RefreshControl
            refreshing={refrescando}
            onRefresh={onRefresh}
            colors={[colors.primary]}
          />
        }
        ListEmptyComponent={
          <View style={styles.center}>
            <Text style={styles.emptySub}>
              {error ?? 'Aún no tienes reservas registradas con esta cuenta.'}
            </Text>
            <Button title="Reintentar" color={colors.primary} onPress={() => void cargar()} />
          </View>
        }
        renderItem={({ item }) => {
          const canceladaOAsistida = esEstadoFinal(item.status);
          const permiteCancelar = !canceladaOAsistida && puedeCancelar(item.checkin, 24);
          const checkInStr = String(item.checkin).slice(0, 10);
          const checkOutStr = String(item.checkout).slice(0, 10);

          return (
            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.locator}>{item.locator}</Text>
                <View
                  style={[
                    styles.statusPill,
                    canceladaOAsistida && item.status.toUpperCase().includes('CANCEL')
                      ? { backgroundColor: colors.dangerBg }
                      : { backgroundColor: colors.successBg },
                  ]}
                >
                  <Text
                    style={[
                      styles.statusText,
                      canceladaOAsistida && item.status.toUpperCase().includes('CANCEL')
                        ? { color: colors.danger }
                        : { color: colors.success },
                    ]}
                  >
                    {item.status}
                  </Text>
                </View>
              </View>

              <Text style={styles.propTitle}>{item.alojamiento_titulo}</Text>
              <Text style={styles.muted}>
                {item.nombre_producto} · {item.noches} noche(s)
              </Text>
              <Text style={styles.muted}>
                {checkInStr} → {checkOutStr}
              </Text>
              <Text style={styles.policy}>
                Política: {formatearPolitica(item.politica_cancelacion)}
              </Text>
              <Text style={styles.price}>
                {item.currency || 'USD'} {Number(item.total_price).toFixed(2)}
              </Text>

              <View style={styles.actionsRow}>
                <Pressable
                  style={styles.qrBtn}
                  onPress={() =>
                    navigation.navigate('VoucherQr', {
                      locator: item.locator,
                      orderId: item.order_id,
                      alojamientoTitulo: item.alojamiento_titulo,
                      habitacionNombre: item.nombre_producto,
                      checkInIso: checkInStr,
                      checkOutIso: checkOutStr,
                      totalPrice: Number(item.total_price),
                      currency: item.currency || 'USD',
                      status: item.status,
                    })
                  }
                >
                  <Text style={styles.qrBtnText}>Ver Voucher QR</Text>
                </Pressable>

                {permiteCancelar ? (
                  <Pressable
                    disabled={cancelandoId === item.order_id}
                    style={[
                      styles.cancelBtn,
                      cancelandoId === item.order_id && { opacity: 0.6 },
                    ]}
                    onPress={() => solicitarCancelacion(item)}
                  >
                    <Text style={styles.cancelBtnText}>
                      {cancelandoId === item.order_id ? 'Cancelando...' : 'Cancelar'}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          );
        }}
      />
    </View>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    center: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 28,
      backgroundColor: colors.background,
    },
    emptyTitle: { fontSize: 18, fontWeight: '800', color: colors.text, marginBottom: 6 },
    emptySub: { fontSize: 14, color: colors.textMuted, textAlign: 'center', marginBottom: 16 },
    authBtn: {
      backgroundColor: colors.primary,
      paddingHorizontal: 20,
      paddingVertical: 12,
      borderRadius: 10,
    },
    authBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
    userBar: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: 14,
      paddingVertical: 10,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    userText: { fontSize: 12, color: colors.textMuted, flex: 1, paddingRight: 10 },
    logoutText: { fontSize: 13, fontWeight: '700', color: colors.danger },
    offlineBanner: {
      backgroundColor: colors.warningBg,
      borderBottomWidth: 1,
      borderBottomColor: colors.warning,
      paddingHorizontal: 14,
      paddingVertical: 8,
    },
    offlineBannerText: { fontSize: 12, fontWeight: '700', color: colors.warning },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 12,
      padding: 14,
      borderWidth: 1,
      borderColor: colors.border,
    },
    rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    locator: { fontSize: 14, fontWeight: '800', color: colors.primary },
    statusPill: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999 },
    statusText: { fontSize: 11, fontWeight: '800' },
    propTitle: { fontSize: 16, fontWeight: '800', color: colors.text, marginTop: 6 },
    muted: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
    policy: { fontSize: 12, color: colors.secondary, fontWeight: '600', marginTop: 4 },
    price: { fontSize: 16, fontWeight: '800', color: colors.text, marginTop: 6 },
    actionsRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
    qrBtn: {
      flex: 1,
      backgroundColor: colors.primary,
      paddingVertical: 10,
      borderRadius: 8,
      alignItems: 'center',
    },
    qrBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
    cancelBtn: {
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderRadius: 8,
      backgroundColor: colors.dangerBg,
      borderWidth: 1,
      borderColor: colors.danger,
      alignItems: 'center',
    },
    cancelBtnText: { color: colors.danger, fontWeight: '700', fontSize: 13 },
  });
