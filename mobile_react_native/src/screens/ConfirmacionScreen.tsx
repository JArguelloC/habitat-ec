import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { AppColors } from '../config';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useConfirmarReserva } from '../hooks/useConfirmarReserva';
import { formatearPolitica } from '../types';
import type { RootStackParamList } from '../navigation/AppNavigator';

type Props = NativeStackScreenProps<RootStackParamList, 'Confirmacion'>;

export default function ConfirmacionScreen({ route, navigation }: Props) {
  const {
    alojamientoTitulo,
    ciudad,
    producto,
    checkInIso,
    checkOutIso,
    noches,
    adultos,
    cuartos,
    preview,
    canalProtocolo,
    politicaCodigo,
  } = route.params;

  const { usuario, cerrarSesion } = useAuth();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { confirmar, enviando, error } = useConfirmarReserva();

  const [nombre, setNombre] = useState(usuario?.nombre ?? '');
  const [apellido, setApellido] = useState(usuario?.apellido ?? '');
  const [email, setEmail] = useState(usuario?.correo ?? '');
  const [ultimosCuatro, setUltimosCuatro] = useState('4242');
  const [formError, setFormError] = useState<string | null>(null);
  const [segundosRestantes, setSegundosRestantes] = useState<number>(() =>
    Math.max(0, Math.floor((new Date(preview.expiresAt).getTime() - Date.now()) / 1000)),
  );

  useEffect(() => {
    if (usuario) {
      if (!nombre) setNombre(usuario.nombre);
      if (!apellido) setApellido(usuario.apellido);
      if (!email) setEmail(usuario.correo);
    }
  }, [usuario, nombre, apellido, email]);

  useEffect(() => {
    const id = setInterval(() => {
      const rem = Math.max(
        0,
        Math.floor((new Date(preview.expiresAt).getTime() - Date.now()) / 1000),
      );
      setSegundosRestantes(rem);
    }, 1000);
    return () => clearInterval(id);
  }, [preview.expiresAt]);

  const tiempoTexto = useMemo(() => {
    const min = String(Math.floor(segundosRestantes / 60)).padStart(2, '0');
    const sec = String(segundosRestantes % 60).padStart(2, '0');
    return `${min}:${sec}`;
  }, [segundosRestantes]);

  const holdExpirado = segundosRestantes <= 0;

  async function handleConfirmar() {
    setFormError(null);
    if (holdExpirado) {
      setFormError('El bloqueo de 15 minutos expiró. Regresa para cotizar nuevamente.');
      return;
    }
    if (!nombre.trim() || !apellido.trim() || !email.includes('@')) {
      setFormError('Completa nombre, apellido y un correo electrónico válido.');
      return;
    }

    const orden = await confirmar({
      orderPreviewId: preview.orderPreviewId,
      metodoPago: 'TARJETA_CREDITO',
      ultimosCuatro: ultimosCuatro.replace(/\D/g, '').slice(-4) || '4242',
      customer: {
        nombre: nombre.trim(),
        apellido: apellido.trim(),
        email: email.trim().toLowerCase(),
      },
      canalProtocolo,
      politicaCodigo,
    });

    if (orden) {
      navigation.replace('VoucherQr', {
        locator: orden.locator,
        orderId: orden.orderId,
        alojamientoTitulo,
        habitacionNombre: producto.nombreProducto,
        checkInIso,
        checkOutIso,
        totalPrice: Number(orden.totalPrice),
        currency: orden.currency || 'USD',
        status: orden.status,
      });
    }
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={[styles.timerBox, holdExpirado && { backgroundColor: colors.dangerBg }]}>
          <Text style={[styles.timerText, holdExpirado && { color: colors.danger }]}>
            {holdExpirado
              ? 'Hold expirado — vuelve a cotizar disponibilidad'
              : `Cupo retenido por ${tiempoTexto} min`}
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Resumen de Reserva Única</Text>
          <Text style={styles.propTitle}>{alojamientoTitulo}</Text>
          <Text style={styles.muted}>
            {ciudad} · {producto.nombreProducto}
          </Text>
          <Text style={styles.muted}>
            {checkInIso} → {checkOutIso} ({noches} noches · {cuartos} hab. · {adultos} adultos)
          </Text>
          <Text style={styles.meta}>Política: {formatearPolitica(politicaCodigo)}</Text>

          <View style={styles.divider} />
          <View style={styles.rowBetween}>
            <Text style={styles.muted}>Subtotal</Text>
            <Text style={styles.val}>US$ {Number(preview.subtotal).toFixed(2)}</Text>
          </View>
          <View style={styles.rowBetween}>
            <Text style={styles.muted}>IVA Ecuador (15%)</Text>
            <Text style={styles.val}>US$ {Number(preview.iva).toFixed(2)}</Text>
          </View>
          <View style={[styles.rowBetween, { marginTop: 6 }]}>
            <Text style={styles.totalLabel}>Total a Pagar</Text>
            <Text style={styles.totalPrice}>
              {preview.currency} {Number(preview.totalPrice).toFixed(2)}
            </Text>
          </View>
        </View>

        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.sectionTitle}>Datos del Huésped</Text>
            {!usuario ? (
              <Pressable onPress={() => void cerrarSesion()}>
                <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 13 }}>
                  Iniciar sesión
                </Text>
              </Pressable>
            ) : null}
          </View>

          <Text style={styles.label}>Nombre</Text>
          <TextInput
            style={styles.input}
            value={nombre}
            onChangeText={setNombre}
            placeholder="Nombre"
            placeholderTextColor={colors.textMuted}
          />

          <Text style={styles.label}>Apellido</Text>
          <TextInput
            style={styles.input}
            value={apellido}
            onChangeText={setApellido}
            placeholder="Apellido"
            placeholderTextColor={colors.textMuted}
          />

          <Text style={styles.label}>Correo electrónico (vincula a Mis Reservas)</Text>
          <TextInput
            style={styles.input}
            value={email}
            onChangeText={setEmail}
            placeholder="correo@ejemplo.com"
            autoCapitalize="none"
            keyboardType="email-address"
            placeholderTextColor={colors.textMuted}
          />

          <Text style={styles.label}>Últimos 4 dígitos de tarjeta</Text>
          <TextInput
            style={styles.input}
            value={ultimosCuatro}
            onChangeText={setUltimosCuatro}
            maxLength={4}
            keyboardType="number-pad"
            placeholder="4242"
            placeholderTextColor={colors.textMuted}
          />
        </View>

        {formError || error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{formError ?? error}</Text>
          </View>
        ) : null}

        <Pressable
          disabled={enviando || holdExpirado}
          onPress={handleConfirmar}
          style={[styles.confirmBtn, (enviando || holdExpirado) && { opacity: 0.55 }]}
        >
          {enviando ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.confirmBtnText}>Confirmar y Emitir Voucher</Text>
          )}
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    container: { padding: 14, paddingBottom: 32 },
    timerBox: {
      backgroundColor: colors.warningBg,
      borderRadius: 10,
      padding: 10,
      marginBottom: 10,
      alignItems: 'center',
    },
    timerText: { color: colors.warning, fontWeight: '700', fontSize: 13 },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 12,
      padding: 14,
      marginBottom: 12,
      borderWidth: 1,
      borderColor: colors.border,
    },
    sectionTitle: { fontSize: 15, fontWeight: '800', color: colors.text, marginBottom: 8 },
    propTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
    muted: { fontSize: 13, color: colors.textMuted, marginTop: 3 },
    meta: { fontSize: 12, color: colors.primary, fontWeight: '600', marginTop: 6 },
    divider: { height: 1, backgroundColor: colors.border, marginVertical: 10 },
    rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    val: { fontSize: 14, fontWeight: '600', color: colors.text },
    totalLabel: { fontSize: 16, fontWeight: '800', color: colors.text },
    totalPrice: { fontSize: 18, fontWeight: '800', color: colors.primary },
    label: { fontSize: 12, fontWeight: '600', color: colors.text, marginTop: 8, marginBottom: 4 },
    input: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 9,
      backgroundColor: colors.background,
      color: colors.text,
    },
    errorBox: {
      backgroundColor: colors.dangerBg,
      padding: 12,
      borderRadius: 10,
      marginBottom: 12,
    },
    errorText: { color: colors.danger, fontSize: 13, fontWeight: '600' },
    confirmBtn: {
      backgroundColor: colors.primary,
      paddingVertical: 14,
      borderRadius: 10,
      alignItems: 'center',
    },
    confirmBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
  });
