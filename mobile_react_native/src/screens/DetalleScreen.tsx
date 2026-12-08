import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Button,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { AppColors } from '../config';
import {
  crearHoldPreview,
  getCalendarioProducto,
  getDetalleAlojamiento,
  mensajeDeError,
} from '../api/client';
import { useTheme } from '../context/ThemeContext';
import {
  AlojamientoDetalle,
  calcularNoches,
  CalendarioDia,
  formatearFechaIso,
  formatearPolitica,
  HabitacionProducto,
} from '../types';
import type { RootStackParamList } from '../navigation/AppNavigator';

type Props = NativeStackScreenProps<RootStackParamList, 'Detalle'>;

function addDays(base: Date, days: number): Date {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  return d;
}

export default function DetalleScreen({ route, navigation }: Props) {
  const { servicio } = route.params;
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [detalle, setDetalle] = useState<AlojamientoDetalle | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const hoy = useMemo(() => new Date(), []);
  const [checkIn, setCheckIn] = useState<Date>(() => addDays(new Date(), 2));
  const [checkOut, setCheckOut] = useState<Date>(() => addDays(new Date(), 4));
  const [showInPicker, setShowInPicker] = useState(false);
  const [showOutPicker, setShowOutPicker] = useState(false);

  const [selectedProdId, setSelectedProdId] = useState<string>('');
  const [calendarioMap, setCalendarioMap] = useState<Record<string, CalendarioDia[]>>({});
  const [adultos, setAdultos] = useState(2);
  const [ninos, setNinos] = useState(0);
  const [cuartos, setCuartos] = useState(1);
  const [reservando, setReservando] = useState(false);
  const [errorReserva, setErrorReserva] = useState<string | null>(null);

  const checkInIso = useMemo(() => formatearFechaIso(checkIn), [checkIn]);
  const checkOutIso = useMemo(() => formatearFechaIso(checkOut), [checkOut]);
  const noches = useMemo(() => calcularNoches(checkIn, checkOut), [checkIn, checkOut]);

  const cargarDetalle = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const data = await getDetalleAlojamiento(servicio.id);
      setDetalle(data);
      const disponibles = data.productos.filter((p) => Number(p.cantidadCuartosInventario) > 0);
      if (disponibles.length > 0) {
        setSelectedProdId(disponibles[0].productoId);
      } else if (data.productos.length > 0) {
        setSelectedProdId(data.productos[0].productoId);
      }
      setCuartos(1);
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setCargando(false);
    }
  }, [servicio.id]);

  useEffect(() => {
    void cargarDetalle();
  }, [cargarDetalle]);

  useEffect(() => {
    if (!detalle || detalle.productos.length === 0) return;
    let active = true;
    (async () => {
      const entries = await Promise.all(
        detalle.productos.map(async (prod) => {
          try {
            const dias = await getCalendarioProducto(prod.productoId, checkInIso, checkOutIso);
            return [prod.productoId, dias] as const;
          } catch {
            return [prod.productoId, [] as CalendarioDia[]] as const;
          }
        }),
      );
      if (active) {
        setCalendarioMap(Object.fromEntries(entries));
      }
    })();
    return () => {
      active = false;
    };
  }, [detalle, checkInIso, checkOutIso]);

  function getStockProducto(prod: HabitacionProducto): number {
    const base = Number(prod.cantidadCuartosInventario || 0);
    const dias = calendarioMap[prod.productoId];
    if (!dias || dias.length === 0) return base;
    const minCal = Math.min(...dias.map((d) => Number(d.cuartosDisponibles ?? base)));
    const bloqueado = dias.some(
      (d) => d.estadoDia === 'AGOTADO' || d.estadoDia === 'BLOQUEADO_ANFITRION',
    );
    return bloqueado ? 0 : Math.min(base, minCal);
  }

  const productoActivo = useMemo(
    () => detalle?.productos.find((p) => p.productoId === selectedProdId) ?? null,
    [detalle, selectedProdId],
  );

  const stockActivo = productoActivo ? getStockProducto(productoActivo) : 0;
  const maxCuartosPermitidos = Math.max(1, stockActivo);
  const maxAdultosPermitidos = productoActivo
    ? Math.max(10, Number(productoActivo.capacidadAdultos || 2) * cuartos)
    : 20;
  const maxNinosPermitidos = productoActivo
    ? Math.max(10, Number(productoActivo.capacidadNinos || 4) * cuartos)
    : 10;

  useEffect(() => {
    if (stockActivo > 0 && cuartos > stockActivo) {
      setCuartos(stockActivo);
    }
  }, [stockActivo, cuartos]);

  const contratoPreferido = useMemo(() => {
    if (!detalle || detalle.contratos.length === 0) {
      return { codigo_protocolo: 'WEB_REST', codigo_politica: 'FREE_CANCELLATION' };
    }
    return (
      detalle.contratos.find((c) => c.codigo_protocolo === 'WEB_REST') ?? detalle.contratos[0]
    );
  }, [detalle]);

  function onChangeCheckIn(_event: DateTimePickerEvent, selected?: Date) {
    if (Platform.OS === 'android') setShowInPicker(false);
    if (!selected) return;
    setCheckIn(selected);
    if (selected >= checkOut) {
      setCheckOut(addDays(selected, 1));
    }
  }

  function onChangeCheckOut(_event: DateTimePickerEvent, selected?: Date) {
    if (Platform.OS === 'android') setShowOutPicker(false);
    if (!selected) return;
    const minOut = addDays(checkIn, 1);
    setCheckOut(selected < minOut ? minOut : selected);
  }

  async function handleContinuarReserva() {
    if (!detalle || !productoActivo || reservando) return;
    setErrorReserva(null);

    if (stockActivo < cuartos) {
      setErrorReserva('No hay suficientes habitaciones disponibles para las fechas elegidas.');
      return;
    }

    setReservando(true);
    try {
      const preview = await crearHoldPreview({
        alojamientoId: Number(detalle.alojamiento.alojamiento_id),
        productoId: productoActivo.productoId,
        checkin: checkInIso,
        checkout: checkOutIso,
        adultos,
        ninos,
        cuartos,
      });

      navigation.navigate('Confirmacion', {
        alojamientoId: Number(detalle.alojamiento.alojamiento_id),
        alojamientoTitulo: detalle.alojamiento.titulo,
        ciudad: detalle.alojamiento.ciudad,
        producto: productoActivo,
        checkInIso,
        checkOutIso,
        noches,
        adultos,
        ninos,
        cuartos,
        preview,
        canalProtocolo: contratoPreferido.codigo_protocolo || 'WEB_REST',
        politicaCodigo: contratoPreferido.codigo_politica || 'FREE_CANCELLATION',
      });
    } catch (e) {
      setErrorReserva(mensajeDeError(e));
    } finally {
      setReservando(false);
    }
  }

  if (cargando) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.muted}>Cargando ficha del alojamiento...</Text>
      </View>
    );
  }

  if (error || !detalle) {
    return (
      <View style={styles.center}>
        <Text style={[styles.muted, { textAlign: 'center', marginBottom: 14 }]}>
          {error ?? 'No se pudo obtener la información del alojamiento.'}
        </Text>
        <Button title="Reintentar" color={colors.primary} onPress={() => void cargarDetalle()} />
      </View>
    );
  }

  const portada = detalle.fotos[0]?.url_imagen ?? servicio.imagenUrl;
  const totalEstimado = productoActivo
    ? noches * Number(productoActivo.precioBaseNoche) * cuartos
    : null;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {portada ? <Image source={{ uri: portada }} style={styles.heroImage} /> : null}

      <View style={styles.card}>
        <Text style={styles.tag}>{detalle.alojamiento.tipo_alojamiento}</Text>
        <Text style={styles.title}>{detalle.alojamiento.titulo}</Text>
        <Text style={styles.muted}>
          {detalle.alojamiento.ciudad}, {detalle.alojamiento.provincia} ·{' '}
          {detalle.alojamiento.direccion}
        </Text>
        <Text style={styles.meta}>
          Check-in {detalle.alojamiento.horaCheckin || '14:00'} · Check-out{' '}
          {detalle.alojamiento.horaCheckout || '12:00'} · Política:{' '}
          {formatearPolitica(contratoPreferido.codigo_politica)}
        </Text>
        {detalle.alojamiento.descripcion ? (
          <Text style={styles.desc}>{detalle.alojamiento.descripcion}</Text>
        ) : null}
      </View>

      {/* Selector de Fechas (Check-in / Check-out) */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>1. Fechas de Estancia ({noches} noches)</Text>
        <View style={styles.dateRow}>
          <Pressable style={styles.dateBox} onPress={() => setShowInPicker(true)}>
            <Text style={styles.dateLabel}>Check-in</Text>
            <Text style={styles.dateVal}>{checkInIso}</Text>
          </Pressable>
          <Pressable style={styles.dateBox} onPress={() => setShowOutPicker(true)}>
            <Text style={styles.dateLabel}>Check-out</Text>
            <Text style={styles.dateVal}>{checkOutIso}</Text>
          </Pressable>
        </View>

        {showInPicker ? (
          <DateTimePicker
            value={checkIn}
            mode="date"
            minimumDate={hoy}
            onChange={onChangeCheckIn}
          />
        ) : null}

        {showOutPicker ? (
          <DateTimePicker
            value={checkOut}
            mode="date"
            minimumDate={addDays(checkIn, 1)}
            onChange={onChangeCheckOut}
          />
        ) : null}

        {/* Contadores de huéspedes y habitaciones */}
        <View style={styles.countersRow}>
          <View style={styles.counterItem}>
            <Text style={styles.dateLabel}>Adultos</Text>
            <View style={styles.counterControls}>
              <Pressable
                hitSlop={10}
                disabled={adultos <= 1}
                style={[styles.counterBtn, adultos <= 1 && styles.counterBtnDisabled]}
                onPress={() => setAdultos((v) => Math.max(1, v - 1))}
              >
                <Text style={styles.counterBtnText}>−</Text>
              </Pressable>
              <Text style={styles.counterVal}>{adultos}</Text>
              <Pressable
                hitSlop={10}
                disabled={adultos >= maxAdultosPermitidos}
                style={[
                  styles.counterBtn,
                  adultos >= maxAdultosPermitidos && styles.counterBtnDisabled,
                ]}
                onPress={() => setAdultos((v) => Math.min(maxAdultosPermitidos, v + 1))}
              >
                <Text style={styles.counterBtnText}>+</Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.counterItem}>
            <Text style={styles.dateLabel}>Niños</Text>
            <View style={styles.counterControls}>
              <Pressable
                hitSlop={10}
                disabled={ninos <= 0}
                style={[styles.counterBtn, ninos <= 0 && styles.counterBtnDisabled]}
                onPress={() => setNinos((v) => Math.max(0, v - 1))}
              >
                <Text style={styles.counterBtnText}>−</Text>
              </Pressable>
              <Text style={styles.counterVal}>{ninos}</Text>
              <Pressable
                hitSlop={10}
                disabled={ninos >= maxNinosPermitidos}
                style={[
                  styles.counterBtn,
                  ninos >= maxNinosPermitidos && styles.counterBtnDisabled,
                ]}
                onPress={() => setNinos((v) => Math.min(maxNinosPermitidos, v + 1))}
              >
                <Text style={styles.counterBtnText}>+</Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.counterItem}>
            <Text style={styles.dateLabel}>Habitaciones</Text>
            <View style={styles.counterControls}>
              <Pressable
                hitSlop={10}
                disabled={cuartos <= 1}
                style={[styles.counterBtn, cuartos <= 1 && styles.counterBtnDisabled]}
                onPress={() => setCuartos((v) => Math.max(1, v - 1))}
              >
                <Text style={styles.counterBtnText}>−</Text>
              </Pressable>
              <Text style={styles.counterVal}>{cuartos}</Text>
              <Pressable
                hitSlop={10}
                disabled={cuartos >= maxCuartosPermitidos}
                style={[
                  styles.counterBtn,
                  cuartos >= maxCuartosPermitidos && styles.counterBtnDisabled,
                ]}
                onPress={() => setCuartos((v) => Math.min(maxCuartosPermitidos, v + 1))}
              >
                <Text style={styles.counterBtnText}>+</Text>
              </Pressable>
            </View>
            <Text style={styles.counterHint}>Máx. {maxCuartosPermitidos}</Text>
          </View>
        </View>
      </View>

      {/* Selector de Tipo de Habitación (real desde API) */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>2. Selecciona Tipo de Habitación</Text>
        {detalle.productos.length === 0 ? (
          <Text style={styles.muted}>No hay habitaciones registradas para este alojamiento.</Text>
        ) : (
          detalle.productos.map((prod) => {
            const stock = getStockProducto(prod);
            const sinCupo = stock <= 0;
            const seleccionado = prod.productoId === selectedProdId;
            return (
              <Pressable
                key={prod.productoId}
                disabled={sinCupo}
                onPress={() => {
                  setSelectedProdId(prod.productoId);
                  setCuartos(1);
                }}
                style={[
                  styles.roomBox,
                  seleccionado && styles.roomBoxActive,
                  sinCupo && styles.roomBoxDisabled,
                ]}
              >
                <View style={styles.rowBetween}>
                  <Text style={styles.roomName}>{prod.nombreProducto}</Text>
                  <Text style={styles.roomPrice}>
                    US$ {Number(prod.precioBaseNoche).toFixed(2)}/noche
                  </Text>
                </View>
                <Text style={styles.muted}>
                  Capacidad: {prod.capacidadAdultos} adultos
                  {prod.capacidadNinos > 0 ? ` · ${prod.capacidadNinos} niños` : ''} ·{' '}
                  {prod.camas} · {prod.mealPlanNombre}
                </Text>
                <Text style={[styles.stockTag, sinCupo && { color: colors.danger }]}>
                  {sinCupo ? 'Agotado en estas fechas' : `${stock} disponibles`}
                </Text>
              </Pressable>
            );
          })
        )}
      </View>

      {errorReserva ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{errorReserva}</Text>
        </View>
      ) : null}

      <View style={styles.footerCard}>
        <View style={styles.rowBetween}>
          <View>
            <Text style={styles.dateLabel}>
              {noches} noche(s) × {cuartos} habitación(es)
            </Text>
            <Text style={styles.totalText}>
              {totalEstimado !== null ? `US$ ${totalEstimado.toFixed(2)}` : 'Sin habitación'}
            </Text>
          </View>
          <Pressable
            disabled={!productoActivo || stockActivo <= 0 || reservando}
            onPress={handleContinuarReserva}
            style={[
              styles.reserveBtn,
              (!productoActivo || stockActivo <= 0 || reservando) && { opacity: 0.55 },
            ]}
          >
            {reservando ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.reserveBtnText}>Reservar</Text>
            )}
          </Pressable>
        </View>
      </View>
    </ScrollView>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    center: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 24,
      backgroundColor: colors.background,
    },
    container: { paddingBottom: 28, backgroundColor: colors.background },
    heroImage: { width: '100%', height: 220, backgroundColor: colors.surfaceMuted },
    card: {
      backgroundColor: colors.surface,
      marginHorizontal: 14,
      marginTop: 12,
      borderRadius: 12,
      padding: 14,
      borderWidth: 1,
      borderColor: colors.border,
    },
    tag: { fontSize: 11, fontWeight: '700', color: colors.secondary, textTransform: 'uppercase' },
    title: { fontSize: 20, fontWeight: '800', color: colors.text, marginTop: 4 },
    muted: { fontSize: 13, color: colors.textMuted, marginTop: 4 },
    meta: { fontSize: 12, color: colors.primary, fontWeight: '600', marginTop: 6 },
    desc: { fontSize: 14, color: colors.text, marginTop: 8, lineHeight: 20 },
    sectionTitle: { fontSize: 15, fontWeight: '800', color: colors.text, marginBottom: 10 },
    dateRow: { flexDirection: 'row', gap: 10 },
    dateBox: {
      flex: 1,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      padding: 10,
      backgroundColor: colors.background,
    },
    dateLabel: { fontSize: 12, color: colors.textMuted, fontWeight: '600' },
    dateVal: { fontSize: 15, fontWeight: '700', color: colors.text, marginTop: 2 },
    countersRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
    counterItem: {
      flex: 1,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      padding: 8,
      alignItems: 'center',
      backgroundColor: colors.background,
    },
    counterControls: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
    counterBtn: {
      width: 30,
      height: 30,
      borderRadius: 15,
      backgroundColor: colors.surfaceMuted,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    counterBtnDisabled: { opacity: 0.38 },
    counterBtnText: { fontSize: 17, fontWeight: '800', color: colors.text, lineHeight: 20 },
    counterVal: { fontSize: 15, fontWeight: '700', color: colors.text, minWidth: 16, textAlign: 'center' },
    counterHint: { fontSize: 10, color: colors.textMuted, marginTop: 4 },
    roomBox: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      padding: 12,
      marginBottom: 8,
      backgroundColor: colors.background,
    },
    roomBoxActive: { borderColor: colors.primary, borderWidth: 2, backgroundColor: colors.activeRoomBg },
    roomBoxDisabled: { opacity: 0.45 },
    rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    roomName: { fontSize: 15, fontWeight: '700', color: colors.text, flex: 1, paddingRight: 8 },
    roomPrice: { fontSize: 14, fontWeight: '800', color: colors.primary },
    stockTag: { fontSize: 12, fontWeight: '700', color: colors.success, marginTop: 4 },
    errorBox: {
      marginHorizontal: 14,
      marginTop: 10,
      padding: 12,
      borderRadius: 10,
      backgroundColor: colors.dangerBg,
    },
    errorText: { color: colors.danger, fontSize: 13, fontWeight: '600' },
    footerCard: {
      backgroundColor: colors.surface,
      marginHorizontal: 14,
      marginTop: 12,
      borderRadius: 12,
      padding: 14,
      borderWidth: 1,
      borderColor: colors.border,
    },
    totalText: { fontSize: 20, fontWeight: '800', color: colors.primary },
    reserveBtn: {
      backgroundColor: colors.primary,
      paddingHorizontal: 22,
      paddingVertical: 12,
      borderRadius: 10,
    },
    reserveBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
  });
