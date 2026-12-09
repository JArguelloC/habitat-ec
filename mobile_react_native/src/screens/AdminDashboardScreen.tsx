import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { AppColors } from '../config';
import {
  actualizarAlojamientoAdmin,
  aprobarTransferenciaAdmin,
  cambiarEstadoLimpiezaAdmin,
  cancelarOrdenMostradorAdmin,
  confirmarCheckinAdmin,
  confirmarCheckoutAdmin,
  confirmarLimpiezaHabitacionAdmin,
  eliminarAlojamientoDefinitivoAdmin,
  getEstadosHabitacionesAdmin,
  getLiquidacionesAdmin,
  getMisAlojamientosAdmin,
  getRecepcionOrdenesAdmin,
  mensajeDeError,
  pausarAlojamientoAdmin,
  rechazarTransferenciaAdmin,
} from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useAdminRealtimeSync } from '../hooks/useAdminRealtimeSync';
import EditarAlojamientoModal from '../components/EditarAlojamientoModal';
import HabitacionesLimpiezaModal from '../components/HabitacionesLimpiezaModal';
import type {
  HostPropertyItem,
  LiquidacionItem,
  ReceptionOrderItem,
  RoomStatesResponse,
} from '../types';
import type { RootStackParamList } from '../navigation/AppNavigator';

type Props = NativeStackScreenProps<RootStackParamList, 'AdminDashboard'>;
type AdminTab = 'recepcion' | 'alojamientos' | 'finanzas';

export default function AdminDashboardScreen({ navigation }: Props) {
  const { usuario, cerrarSesion } = useAuth();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const isFocused = useIsFocused();
  const isSuperadmin = Boolean(usuario?.roles?.includes('SUPERADMIN'));
  const roomModalPropIdRef = useRef<number | null>(null);

  const [tab, setTab] = useState<AdminTab>('recepcion');
  const [cargando, setCargando] = useState(true);
  const [refrescando, setRefrescando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [propiedades, setPropiedades] = useState<HostPropertyItem[]>([]);
  const [ordenes, setOrdenes] = useState<ReceptionOrderItem[]>([]);
  const [liquidaciones, setLiquidaciones] = useState<LiquidacionItem[]>([]);
  const [selectedPropId, setSelectedPropId] = useState<number | undefined>(undefined);

  const [roomModalVisible, setRoomModalVisible] = useState(false);
  const [roomStatesProp, setRoomStatesProp] = useState<RoomStatesResponse | null>(null);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingProp, setEditingProp] = useState<HostPropertyItem | null>(null);
  const [deletingProp, setDeletingProp] = useState<HostPropertyItem | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  // Modal de Check-in asistido + Notificación Push a Booking Central
  const [checkinOrder, setCheckinOrder] = useState<ReceptionOrderItem | null>(null);
  const [docTitular, setDocTitular] = useState('');
  const [huespedesReales, setHuespedesReales] = useState('1');
  const [obsCheckin, setObsCheckin] = useState(
    'Huésped verificado en mostrador y llaves entregadas.',
  );
  const [sendingCheckin, setSendingCheckin] = useState(false);

  const cargar = useCallback(
    async (silencioso = false) => {
      if (!silencioso) setError(null);
      try {
        const [propsRes, ordRes, liqRes] = await Promise.all([
          getMisAlojamientosAdmin(),
          getRecepcionOrdenesAdmin(selectedPropId),
          getLiquidacionesAdmin(selectedPropId),
        ]);
        setPropiedades(propsRes);
        setOrdenes(ordRes);
        setLiquidaciones(liqRes);
      } catch (e) {
        if (!silencioso) setError(mensajeDeError(e));
      } finally {
        setCargando(false);
        setRefrescando(false);
      }
    },
    [selectedPropId],
  );

  const refrescarHabitacionesSilencioso = useCallback(async (propId: number) => {
    try {
      const res = await getEstadosHabitacionesAdmin(propId);
      if (roomModalPropIdRef.current === propId) {
        setRoomStatesProp(res);
      }
    } catch {
      // Ignorar fallo transitorio en actualización silenciosa
    }
  }, []);

  const handleRealtimeSync = useCallback(() => {
    void cargar(true);
    if (roomModalPropIdRef.current !== null) {
      void refrescarHabitacionesSilencioso(roomModalPropIdRef.current);
    }
  }, [cargar, refrescarHabitacionesSilencioso]);

  const { realtimeConnected } = useAdminRealtimeSync({
    enabled: isFocused,
    onSyncTrigger: handleRealtimeSync,
  });

  useEffect(() => {
    void cargar();
  }, [cargar]);

  useFocusEffect(
    useCallback(() => {
      void cargar();
    }, [cargar]),
  );

  const onRefresh = useCallback(() => {
    setRefrescando(true);
    void cargar();
  }, [cargar]);

  const resumenFinanciero = useMemo(() => {
    return liquidaciones.reduce(
      (acc, l) => {
        const estado = String(l.orden_estado || '').toUpperCase();
        if (estado.includes('CANCEL') || estado.includes('RECHAZ')) return acc;
        acc.bruto += Number(l.monto_bruto || 0);
        acc.comision += Number(l.comision_plataforma || 0);
        acc.neto += Number(l.monto_neto_pagar || 0);
        return acc;
      },
      { bruto: 0, comision: 0, neto: 0 },
    );
  }, [liquidaciones]);

  async function abrirHousekeeping(propId: number) {
    roomModalPropIdRef.current = propId;
    setRoomModalVisible(true);
    setLoadingRooms(true);
    try {
      const res = await getEstadosHabitacionesAdmin(propId);
      setRoomStatesProp(res);
    } catch (e) {
      Alert.alert('Error', mensajeDeError(e));
      roomModalPropIdRef.current = null;
      setRoomModalVisible(false);
    } finally {
      setLoadingRooms(false);
    }
  }

  function abrirModalCheckin(order: ReceptionOrderItem) {
    setCheckinOrder(order);
    setDocTitular(order.huesped_identificacion || '');
    setHuespedesReales(String(Math.max(1, Number(order.number_of_adults || 1))));
    setObsCheckin(
      order.checkin_observaciones || 'Huésped verificado en mostrador y llaves entregadas.',
    );
  }

  async function ejecutarCheckinPush() {
    if (!checkinOrder || sendingCheckin) return;
    if (!docTitular.trim()) {
      Alert.alert('Validación', 'Ingresa la cédula/pasaporte del titular presentado en mostrador.');
      return;
    }
    setSendingCheckin(true);
    try {
      const res = await confirmarCheckinAdmin(checkinOrder.order_id, {
        documento_titular: docTitular.trim(),
        huespedes_reales: Math.max(1, Number(huespedesReales || 1)),
        admin_id: usuario?.correo || 'anfitrion-mobile',
        observaciones: obsCheckin.trim() || undefined,
      });

      const pushOk = res.bookingCentralNotificado !== false;
      Alert.alert(
        pushOk ? 'Check-in + Booking Central OK' : 'Check-in guardado (Booking sin confirmar)',
        pushOk
          ? `Reserva ${checkinOrder.locator} marcada CONFIRMADO_ASISTIDO y notificada en tiempo real a Booking Central.`
          : `Check-in guardado localmente en Hábitat EC, pero Booking Central respondió HTTP ${res.bookingPushDetalle?.statusCode ?? 'sin respuesta'} (registrado en Outbox).`,
      );
      setCheckinOrder(null);
      await cargar();
    } catch (e) {
      Alert.alert('Error en Check-in', mensajeDeError(e));
    } finally {
      setSendingCheckin(false);
    }
  }

  async function ejecutarCheckout(order: ReceptionOrderItem) {
    setBusyId(order.order_id);
    try {
      const res = await confirmarCheckoutAdmin(order.order_id);
      Alert.alert('Check-out registrado', res.mensaje);
      await cargar();
    } catch (e) {
      Alert.alert('Error en Check-out', mensajeDeError(e));
    } finally {
      setBusyId(null);
    }
  }

  async function ejecutarCancelacionMostrador(order: ReceptionOrderItem) {
    Alert.alert(
      'Cancelar en mostrador',
      `¿Cancelar reserva ${order.locator} y restituir inventario?`,
      [
        { text: 'No', style: 'cancel' },
        {
          text: 'Sí, cancelar',
          style: 'destructive',
          onPress: async () => {
            setBusyId(order.order_id);
            try {
              await cancelarOrdenMostradorAdmin(order.order_id, 'Cancelada desde panel móvil');
              Alert.alert('Reserva cancelada', 'Stock restaurado y evento B2B emitido.');
              await cargar();
            } catch (e) {
              Alert.alert('No se pudo cancelar', mensajeDeError(e));
            } finally {
              setBusyId(null);
            }
          },
        },
      ],
    );
  }

  async function manejarLimpieza(alojamientoId: number, productoId: string, marcarLimpia: boolean) {
    setBusyId(productoId);
    try {
      const res = marcarLimpia
        ? await confirmarLimpiezaHabitacionAdmin(alojamientoId, productoId)
        : await cambiarEstadoLimpiezaAdmin(alojamientoId, productoId, 'EN_LIMPIEZA');
      Alert.alert('Housekeeping actualizado', res.mensaje);
      await Promise.all([abrirHousekeeping(alojamientoId), cargar()]);
    } catch (e) {
      Alert.alert('Error', mensajeDeError(e));
    } finally {
      setBusyId(null);
    }
  }

  async function manejarTransferencia(orderId: string, aprobar: boolean) {
    setBusyId(orderId);
    try {
      if (aprobar) {
        await aprobarTransferenciaAdmin(orderId);
        Alert.alert('Transferencia aprobada', 'La reserva pasó a estado confirmado.');
      } else {
        await rechazarTransferenciaAdmin(orderId);
        Alert.alert('Transferencia rechazada', 'La reserva fue cancelada.');
      }
      await cargar();
    } catch (e) {
      Alert.alert('Error', mensajeDeError(e));
    } finally {
      setBusyId(null);
    }
  }

  async function ejecutarPausarOReactivar(prop: HostPropertyItem, reactivar: boolean) {
    if (deletingBusy) return;
    setDeletingBusy(true);
    try {
      if (reactivar) {
        await actualizarAlojamientoAdmin(prop.alojamientoId, {
          estadoOperativo: 'PUBLICADO',
          activo: true,
        });
        Alert.alert(
          'Alojamiento reactivado',
          `"${prop.titulo}" vuelve a estar publicado en el catálogo.`,
        );
      } else {
        await pausarAlojamientoAdmin(prop.alojamientoId);
        Alert.alert(
          'Alojamiento pausado',
          `"${prop.titulo}" fue pausado y ocultado del catálogo público.`,
        );
      }
      setDeletingProp(null);
      await cargar();
    } catch (e) {
      Alert.alert('Error', mensajeDeError(e));
    } finally {
      setDeletingBusy(false);
    }
  }

  async function ejecutarEliminarDefinitivo(prop: HostPropertyItem) {
    if (deletingBusy) return;
    setDeletingBusy(true);
    try {
      const res = await eliminarAlojamientoDefinitivoAdmin(prop.alojamientoId);
      if (selectedPropId === prop.alojamientoId) {
        setSelectedPropId(undefined);
      }
      setDeletingProp(null);
      Alert.alert(
        'Alojamiento eliminado',
        res.mensaje || res.message || `"${prop.titulo}" fue eliminado definitivamente.`,
      );
      await cargar();
    } catch (e) {
      Alert.alert('No se pudo eliminar', mensajeDeError(e));
    } finally {
      setDeletingBusy(false);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* Barra superior RBAC + acciones rápidas */}
      <View style={styles.topBar}>
        <View style={{ flex: 1 }}>
          <View style={styles.roleRow}>
            <Text style={styles.roleTag}>
              {isSuperadmin ? 'SUPERADMIN EN MODO ANFITRIÓN' : 'ANFITRIÓN (RBAC ADMIN)'}
            </Text>
            <View
              style={[
                styles.liveBadge,
                {
                  backgroundColor: realtimeConnected ? colors.successBg : colors.surfaceMuted,
                  borderColor: realtimeConnected ? colors.success : colors.border,
                },
              ]}
            >
              <View
                style={[
                  styles.liveDot,
                  { backgroundColor: realtimeConnected ? colors.success : colors.secondary },
                ]}
              />
              <Text
                style={[
                  styles.liveText,
                  { color: realtimeConnected ? colors.success : colors.textMuted },
                ]}
              >
                {realtimeConnected ? 'En vivo · Tiempo Real' : 'Sincronizado'}
              </Text>
            </View>
          </View>
          <Text style={styles.userSub} numberOfLines={1}>
            {usuario?.nombre} {usuario?.apellido} · {usuario?.correo}
          </Text>
        </View>
        <View style={styles.topActions}>
          {isSuperadmin ? (
            <Pressable
              style={styles.pillBtn}
              onPress={() => navigation.navigate('SuperadminDashboard')}
            >
              <Text style={styles.pillBtnText}>Superadmin</Text>
            </Pressable>
          ) : null}
          <Pressable style={styles.pillBtn} onPress={() => navigation.navigate('Catalogo')}>
            <Text style={styles.pillBtnText}>Catálogo</Text>
          </Pressable>
          <Pressable style={styles.logoutBtn} onPress={() => void cerrarSesion()}>
            <Text style={styles.logoutText}>Salir</Text>
          </Pressable>
        </View>
      </View>

      {/* Tabs de gestión */}
      <View style={styles.tabRow}>
        {(
          [
            ['recepcion', `Recepción (${ordenes.length})`],
            ['alojamientos', `Alojamientos (${propiedades.length})`],
            ['finanzas', `Finanzas (${liquidaciones.length})`],
          ] as Array<[AdminTab, string]>
        ).map(([key, label]) => (
          <Pressable
            key={key}
            onPress={() => setTab(key)}
            style={[styles.tabBtn, tab === key && styles.tabBtnActive]}
          >
            <Text style={[styles.tabText, tab === key && styles.tabTextActive]}>{label}</Text>
          </Pressable>
        ))}
      </View>

      {cargando ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.muted}>Sincronizando datos del anfitrión con Azure...</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollBody}
          refreshControl={
            <RefreshControl
              refreshing={refrescando}
              onRefresh={onRefresh}
              colors={[colors.primary]}
            />
          }
        >
          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          {/* Filtro por propiedad cuando existe más de 1 */}
          {propiedades.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterRow}
            >
              <Pressable
                onPress={() => setSelectedPropId(undefined)}
                style={[styles.chip, selectedPropId === undefined && styles.chipActive]}
              >
                <Text style={[styles.chipText, selectedPropId === undefined && styles.chipTextActive]}>
                  Todas ({propiedades.length})
                </Text>
              </Pressable>
              {propiedades.map((p) => (
                <Pressable
                  key={p.alojamientoId}
                  onPress={() => setSelectedPropId(p.alojamientoId)}
                  style={[styles.chip, selectedPropId === p.alojamientoId && styles.chipActive]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      selectedPropId === p.alojamientoId && styles.chipTextActive,
                    ]}
                  >
                    {p.titulo}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          ) : null}

          {tab === 'recepcion' ? (
            ordenes.length === 0 ? (
              <View style={styles.card}>
                <Text style={styles.muted}>No hay reservas en recepción para este filtro.</Text>
              </View>
            ) : (
              ordenes.map((o) => {
                const st = String(o.status || '').toUpperCase();
                const isBooking = Boolean(o.external_order_id);
                const yaCheckin = st === 'CONFIRMADO_ASISTIDO' || st === 'CHECKED_IN';
                const finalizada = st === 'CHECKED_OUT' || st.includes('CANCEL');
                const trabajando = busyId === o.order_id;

                return (
                  <View key={o.order_id} style={styles.card}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.locator}>{o.locator}</Text>
                      <View
                        style={[
                          styles.statusPill,
                          st.includes('CANCEL')
                            ? { backgroundColor: colors.dangerBg }
                            : { backgroundColor: colors.successBg },
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusText,
                            st.includes('CANCEL')
                              ? { color: colors.danger }
                              : { color: colors.success },
                          ]}
                        >
                          {o.status}
                        </Text>
                      </View>
                    </View>

                    {isBooking ? (
                      <Text style={styles.bookingBadge}>
                        Canal B2B: Booking Central ({o.external_order_id})
                      </Text>
                    ) : null}

                    <Text style={styles.cardTitle}>{o.alojamiento_titulo}</Text>
                    <Text style={styles.muted}>
                      Huésped: {o.huesped_nombre} · {o.huesped_correo}
                    </Text>
                    <Text style={styles.muted}>
                      {o.habitacion_nombre} · {o.checkin} → {o.checkout} ({o.noches} noches)
                    </Text>
                    <Text style={styles.price}>
                      Total: {o.currency || 'USD'} {Number(o.total_price || 0).toFixed(2)}
                    </Text>

                    {!finalizada ? (
                      <View style={styles.actionsWrap}>
                        {!yaCheckin ? (
                          <Pressable
                            disabled={trabajando}
                            style={styles.primaryBtn}
                            onPress={() => abrirModalCheckin(o)}
                          >
                            <Text style={styles.primaryBtnText}>Check-in → Push Booking</Text>
                          </Pressable>
                        ) : (
                          <Pressable
                            disabled={trabajando}
                            style={styles.secondaryBtn}
                            onPress={() => void ejecutarCheckout(o)}
                          >
                            <Text style={styles.secondaryBtnText}>Registrar Check-out</Text>
                          </Pressable>
                        )}

                        {!isBooking ? (
                          <Pressable
                            disabled={trabajando}
                            style={styles.dangerBtn}
                            onPress={() => void ejecutarCancelacionMostrador(o)}
                          >
                            <Text style={styles.dangerBtnText}>Cancelar</Text>
                          </Pressable>
                        ) : (
                          <Text style={styles.b2bHint}>
                            Cancelable solo desde Booking Central
                          </Text>
                        )}
                      </View>
                    ) : null}
                  </View>
                );
              })
            )
          ) : null}

          {tab === 'alojamientos' ? (
            <>
              <Pressable
                style={[styles.primaryBtn, { alignItems: 'center' }]}
                onPress={() => navigation.navigate('CrearAlojamientoWizard')}
              >
                <Text style={styles.primaryBtnText}>
                  + Publicar Nuevo Alojamiento (Wizard 4 Pasos)
                </Text>
              </Pressable>

              {propiedades.length === 0 ? (
                <View style={styles.card}>
                  <Text style={styles.muted}>
                    No tienes alojamientos asignados en esta cuenta.
                  </Text>
                </View>
              ) : (
                propiedades.map((p) => {
                  const totalHab = Number(p.totalCuartos || 0);
                  const totalTipos = Number(p.totalTiposHabitacion || 0);
                  const labelHab = totalHab === 1 ? 'habitación' : 'habitaciones';
                  const labelTipos = totalTipos === 1 ? 'tipo hab.' : 'tipos hab.';

                  return (
                    <View key={p.alojamientoId} style={styles.card}>
                      <View style={styles.rowBetween}>
                        <Text style={styles.roleTag}>{p.tipo}</Text>
                        <Text style={styles.statusText}>{p.estadoOperativo}</Text>
                      </View>
                      <Text style={styles.cardTitle}>{p.titulo}</Text>
                      <Text style={styles.muted}>
                        {p.ciudad} · {totalTipos} {labelTipos} · {totalHab} {labelHab}
                      </Text>
                      <Text style={styles.price}>
                        Desde US$ {Number(p.precioBaseNoche || 0).toFixed(2)} / noche
                      </Text>
                      <View style={styles.actionsWrap}>
                        <Pressable
                          style={styles.primaryBtn}
                          onPress={() => void abrirHousekeeping(p.alojamientoId)}
                        >
                          <Text style={styles.primaryBtnText}>
                            Ver Habitaciones & Housekeeping
                          </Text>
                        </Pressable>
                        <Pressable
                          style={styles.secondaryBtn}
                          onPress={() => setEditingProp(p)}
                        >
                          <Text style={styles.secondaryBtnText}>Editar</Text>
                        </Pressable>
                        <Pressable
                          style={styles.dangerBtn}
                          onPress={() => setDeletingProp(p)}
                        >
                          <Text style={styles.dangerBtnText}>Eliminar</Text>
                        </Pressable>
                      </View>
                    </View>
                  );
                })
              )}
            </>
          ) : null}

          {tab === 'finanzas' ? (
            <>
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Resumen Financiero (Regla 85% / 15%)</Text>
                <View style={[styles.rowBetween, { marginTop: 8 }]}>
                  <Text style={styles.muted}>Ingresos Brutos</Text>
                  <Text style={styles.val}>US$ {resumenFinanciero.bruto.toFixed(2)}</Text>
                </View>
                <View style={styles.rowBetween}>
                  <Text style={styles.muted}>Comisión Plataforma (15%)</Text>
                  <Text style={styles.val}>US$ {resumenFinanciero.comision.toFixed(2)}</Text>
                </View>
                <View style={[styles.rowBetween, { marginTop: 4 }]}>
                  <Text style={styles.cardTitle}>Neto Anfitrión (85%)</Text>
                  <Text style={styles.price}>US$ {resumenFinanciero.neto.toFixed(2)}</Text>
                </View>
              </View>

              {liquidaciones.length === 0 ? (
                <View style={styles.card}>
                  <Text style={styles.muted}>No existen liquidaciones registradas aún.</Text>
                </View>
              ) : (
                liquidaciones.map((l) => (
                  <View key={l.liquidacion_id} style={styles.card}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.locator}>{l.orden_localizador}</Text>
                      <Text style={styles.statusText}>{l.estado_liquidacion}</Text>
                    </View>
                    <Text style={styles.cardTitle}>{l.alojamiento_titulo}</Text>
                    <Text style={styles.muted}>
                      Orden: {l.orden_estado} · Pago: {l.metodo_pago || 'TARJETA'}
                    </Text>
                    <Text style={styles.price}>
                      Neto: US$ {Number(l.monto_neto_pagar || 0).toFixed(2)} (Bruto US${' '}
                      {Number(l.monto_bruto || 0).toFixed(2)})
                    </Text>

                    {String(l.orden_estado || '').toUpperCase() === 'PENDIENTE_VERIFICACION' ? (
                      <View style={styles.actionsWrap}>
                        <Pressable
                          disabled={busyId === l.order_id}
                          style={styles.primaryBtn}
                          onPress={() => void manejarTransferencia(l.order_id, true)}
                        >
                          <Text style={styles.primaryBtnText}>Aprobar Transferencia</Text>
                        </Pressable>
                        <Pressable
                          disabled={busyId === l.order_id}
                          style={styles.dangerBtn}
                          onPress={() => void manejarTransferencia(l.order_id, false)}
                        >
                          <Text style={styles.dangerBtnText}>Rechazar</Text>
                        </Pressable>
                      </View>
                    ) : null}
                  </View>
                ))
              )}
            </>
          ) : null}
        </ScrollView>
      )}

      {/* Modal Check-in Asistido con Notificación B2B a Booking Central */}
      <Modal
        visible={Boolean(checkinOrder)}
        transparent
        animationType="slide"
        onRequestClose={() => setCheckinOrder(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.cardTitle}>Check-in en Recepción</Text>
            <Text style={styles.muted}>
              Reserva {checkinOrder?.locator} · Al confirmar se enviará notificación push a Booking
              Central.
            </Text>

            <Text style={styles.label}>Cédula / Pasaporte del titular *</Text>
            <TextInput
              style={styles.input}
              value={docTitular}
              onChangeText={setDocTitular}
              placeholder="Ej. 1712345678"
              placeholderTextColor={colors.textMuted}
            />

            <Text style={styles.label}>Huéspedes reales ingresando</Text>
            <TextInput
              style={styles.input}
              value={huespedesReales}
              onChangeText={setHuespedesReales}
              keyboardType="number-pad"
            />

            <Text style={styles.label}>Observaciones</Text>
            <TextInput
              style={styles.input}
              value={obsCheckin}
              onChangeText={setObsCheckin}
              multiline
            />

            <View style={styles.actionsWrap}>
              <Pressable
                style={styles.secondaryBtn}
                onPress={() => setCheckinOrder(null)}
                disabled={sendingCheckin}
              >
                <Text style={styles.secondaryBtnText}>Cancelar</Text>
              </Pressable>
              <Pressable
                style={styles.primaryBtn}
                onPress={() => void ejecutarCheckinPush()}
                disabled={sendingCheckin}
              >
                <Text style={styles.primaryBtnText}>
                  {sendingCheckin ? 'Enviando a Booking...' : 'Confirmar Check-in'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal Detallado de Habitaciones & Limpieza por Unidades */}
      <HabitacionesLimpiezaModal
        visible={roomModalVisible}
        loading={loadingRooms}
        data={roomStatesProp}
        busyId={busyId}
        onClose={() => {
          roomModalPropIdRef.current = null;
          setRoomModalVisible(false);
        }}
        onConfirmLimpieza={(alojamientoId, productoId) => {
          void manejarLimpieza(alojamientoId, productoId, true);
        }}
        onSolicitarLimpieza={(alojamientoId, productoId) => {
          void manejarLimpieza(alojamientoId, productoId, false);
        }}
      />

      {/* Modal Editar Alojamiento */}
      <EditarAlojamientoModal
        visible={Boolean(editingProp)}
        alojamiento={editingProp}
        onClose={() => setEditingProp(null)}
        onSaved={(msg) => {
          setEditingProp(null);
          Alert.alert('Cambios guardados', msg);
          void cargar();
        }}
      />

      {/* Modal Pausar o Eliminar Definitivamente Alojamiento */}
      <Modal
        visible={Boolean(deletingProp)}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!deletingBusy) setDeletingProp(null);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.cardTitle}>Gestionar baja del alojamiento</Text>
            <Text style={styles.muted}>
              {deletingProp?.titulo} ({deletingProp?.estadoOperativo})
            </Text>
            <Text style={[styles.muted, { marginTop: 8 }]}>
              Puedes pausarlo para ocultarlo temporalmente del catálogo sin perder historial, o
              eliminarlo definitivamente si aún no tiene reservas asociadas.
            </Text>

            <View style={[styles.actionsWrap, { marginTop: 14 }]}>
              {deletingProp &&
              (String(deletingProp.estadoOperativo || '').toUpperCase() !== 'PUBLICADO' ||
                !deletingProp.activo) ? (
                <Pressable
                  style={styles.primaryBtn}
                  disabled={deletingBusy}
                  onPress={() => void ejecutarPausarOReactivar(deletingProp, true)}
                >
                  <Text style={styles.primaryBtnText}>
                    {deletingBusy ? 'Procesando...' : 'Reactivar (Publicar)'}
                  </Text>
                </Pressable>
              ) : deletingProp ? (
                <Pressable
                  style={styles.secondaryBtn}
                  disabled={deletingBusy}
                  onPress={() => void ejecutarPausarOReactivar(deletingProp, false)}
                >
                  <Text style={styles.secondaryBtnText}>
                    {deletingBusy ? 'Procesando...' : 'Pausar (Ocultar)'}
                  </Text>
                </Pressable>
              ) : null}

              {deletingProp ? (
                <Pressable
                  style={styles.dangerBtn}
                  disabled={deletingBusy}
                  onPress={() => void ejecutarEliminarDefinitivo(deletingProp)}
                >
                  <Text style={styles.dangerBtnText}>
                    {deletingBusy ? 'Eliminando...' : 'Eliminar definitivamente'}
                  </Text>
                </Pressable>
              ) : null}

              <Pressable
                style={styles.secondaryBtn}
                disabled={deletingBusy}
                onPress={() => setDeletingProp(null)}
              >
                <Text style={styles.secondaryBtnText}>Cancelar</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    topBar: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      alignItems: 'center',
      backgroundColor: colors.surface,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderBottomWidth: 1,
      borderColor: colors.border,
      gap: 8,
    },
    roleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
    roleTag: { fontSize: 11, fontWeight: '800', color: colors.secondary },
    liveBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: 999,
      borderWidth: 1,
    },
    liveDot: { width: 6, height: 6, borderRadius: 999 },
    liveText: { fontSize: 10, fontWeight: '700' },
    userSub: { fontSize: 12, color: colors.text, fontWeight: '600', marginTop: 2 },
    topActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
    pillBtn: {
      backgroundColor: colors.surfaceMuted,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.border,
    },
    pillBtnText: { fontSize: 12, fontWeight: '700', color: colors.primary },
    logoutBtn: { paddingHorizontal: 8, paddingVertical: 6 },
    logoutText: { fontSize: 12, fontWeight: '700', color: colors.danger },
    tabRow: {
      flexDirection: 'row',
      backgroundColor: colors.surface,
      padding: 6,
      gap: 6,
      borderBottomWidth: 1,
      borderColor: colors.border,
    },
    tabBtn: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
    tabBtnActive: { backgroundColor: colors.primary },
    tabText: { fontSize: 12, fontWeight: '700', color: colors.textMuted },
    tabTextActive: { color: '#FFFFFF' },
    scrollBody: { padding: 14, gap: 12, paddingBottom: 28 },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
    filterRow: { gap: 8, paddingBottom: 4 },
    chip: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipText: { fontSize: 12, fontWeight: '600', color: colors.text },
    chipTextActive: { color: '#FFFFFF' },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 12,
      padding: 14,
      borderWidth: 1,
      borderColor: colors.border,
    },
    rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    locator: { fontSize: 13, fontWeight: '800', color: colors.primary },
    statusPill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
    statusText: { fontSize: 11, fontWeight: '800', color: colors.success },
    bookingBadge: {
      marginTop: 6,
      alignSelf: 'flex-start',
      backgroundColor: colors.warningBg,
      color: colors.warning,
      fontSize: 11,
      fontWeight: '700',
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 6,
    },
    cardTitle: { fontSize: 16, fontWeight: '800', color: colors.text, marginTop: 4 },
    muted: { fontSize: 12, color: colors.textMuted, marginTop: 3 },
    val: { fontSize: 13, fontWeight: '700', color: colors.text },
    price: { fontSize: 15, fontWeight: '800', color: colors.primary, marginTop: 6 },
    actionsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10, alignItems: 'center' },
    primaryBtn: {
      backgroundColor: colors.primary,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 8,
    },
    primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
    secondaryBtn: {
      backgroundColor: colors.surfaceMuted,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.border,
    },
    secondaryBtnText: { color: colors.text, fontWeight: '700', fontSize: 12 },
    dangerBtn: {
      backgroundColor: colors.dangerBg,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 8,
    },
    dangerBtnText: { color: colors.danger, fontWeight: '700', fontSize: 12 },
    b2bHint: { fontSize: 11, fontStyle: 'italic', color: colors.textMuted },
    errorBox: { backgroundColor: colors.dangerBg, borderRadius: 10, padding: 12 },
    errorText: { color: colors.danger, fontSize: 13, fontWeight: '600' },
    modalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.55)',
      justifyContent: 'center',
      padding: 18,
    },
    modalCard: {
      backgroundColor: colors.surface,
      borderRadius: 14,
      padding: 16,
      borderWidth: 1,
      borderColor: colors.border,
    },
    label: { fontSize: 12, fontWeight: '700', color: colors.textMuted, marginTop: 10 },
    input: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      paddingHorizontal: 10,
      paddingVertical: 8,
      marginTop: 4,
      fontSize: 14,
      color: colors.text,
      backgroundColor: colors.background,
    },
  });
