import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useTheme } from '../context/ThemeContext';
import type { RoomStatesResponse, RoomStatusItem, RoomUnitItem } from '../types';

interface HabitacionesLimpiezaModalProps {
  visible: boolean;
  loading: boolean;
  data: RoomStatesResponse | null;
  busyId: string | null;
  onClose: () => void;
  onConfirmLimpieza: (alojamientoId: number, productoId: string) => void;
  onSolicitarLimpieza: (alojamientoId: number, productoId: string) => void;
}

type UnitFilter =
  | 'ALL'
  | 'OCCUPIED'
  | 'HOSPEDADO'
  | 'EN_RESERVA'
  | 'DISPONIBLE'
  | 'EN_LIMPIEZA';

export default function HabitacionesLimpiezaModal({
  visible,
  loading,
  data,
  busyId,
  onClose,
  onConfirmLimpieza,
  onSolicitarLimpieza,
}: HabitacionesLimpiezaModalProps) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const isTablet = width >= 640;

  const [filter, setFilter] = useState<UnitFilter>('ALL');
  const [expandedIds, setExpandedIds] = useState<string[]>([]);
  const [confirmCleanRoom, setConfirmCleanRoom] = useState<RoomStatusItem | null>(null);

  useEffect(() => {
    if (data?.habitaciones && data.habitaciones.length > 0) {
      setExpandedIds(data.habitaciones.map((h) => h.productoId));
    } else {
      setExpandedIds([]);
    }
    setFilter('ALL');
  }, [data]);

  const toggleExpanded = (productoId: string) => {
    setExpandedIds((prev) =>
      prev.includes(productoId) ? prev.filter((id) => id !== productoId) : [...prev, productoId],
    );
  };

  const rooms = data?.habitaciones ?? [];

  const filterCounts = useMemo(() => {
    const allUnits = rooms.flatMap((r) => r.unidades ?? []);
    return {
      ALL: allUnits.length,
      OCCUPIED: allUnits.filter(
        (u) => u.estadoLimpieza === 'HOSPEDADO' || u.estadoLimpieza === 'EN_RESERVA',
      ).length,
      HOSPEDADO: allUnits.filter((u) => u.estadoLimpieza === 'HOSPEDADO').length,
      EN_RESERVA: allUnits.filter((u) => u.estadoLimpieza === 'EN_RESERVA').length,
      DISPONIBLE: allUnits.filter((u) => u.estadoLimpieza === 'DISPONIBLE').length,
      EN_LIMPIEZA: allUnits.filter((u) => u.estadoLimpieza === 'EN_LIMPIEZA').length,
    };
  }, [rooms]);

  const filterOptions: Array<{ id: UnitFilter; label: string }> = [
    { id: 'ALL', label: `Todas (${filterCounts.ALL})` },
    { id: 'OCCUPIED', label: `Reservadas y Check-in (${filterCounts.OCCUPIED})` },
    { id: 'HOSPEDADO', label: `Check-in / Hospedados (${filterCounts.HOSPEDADO})` },
    { id: 'EN_RESERVA', label: `Pendientes de Check-in (${filterCounts.EN_RESERVA})` },
    { id: 'DISPONIBLE', label: `Disponibles (${filterCounts.DISPONIBLE})` },
    { id: 'EN_LIMPIEZA', label: `En Limpieza (${filterCounts.EN_LIMPIEZA})` },
  ];

  const getUnitColors = (estado: string) => {
    switch (estado) {
      case 'HOSPEDADO':
        return { border: colors.purple, bg: colors.purpleBg, text: colors.purple };
      case 'EN_RESERVA':
        return { border: colors.sky, bg: colors.skyBg, text: colors.sky };
      case 'EN_LIMPIEZA':
        return { border: colors.warning, bg: colors.warningBg, text: colors.warning };
      case 'MANTENIMIENTO':
        return { border: colors.border, bg: colors.surfaceMuted, text: colors.textMuted };
      default:
        return { border: colors.success, bg: colors.successBg, text: colors.success };
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View
          style={[
            styles.sheet,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          {/* Header del Modal */}
          <View style={[styles.header, { borderColor: colors.border }]}>
            <View style={{ flex: 1 }}>
              <View style={styles.titleRow}>
                <Text
                  style={[styles.title, { color: colors.text }]}
                  numberOfLines={1}
                >
                  Habitaciones & Limpieza · {data?.alojamientoTitulo || 'Cargando...'}
                </Text>
                <View style={[styles.livePill, { backgroundColor: colors.successBg }]}>
                  <Text style={[styles.liveText, { color: colors.success }]}>● En vivo</Text>
                </View>
              </View>
              <Text style={[styles.subtitle, { color: colors.textMuted }]}>
                Monitorea disponibilidad, huésped actual y ciclo de limpieza post-checkout.
              </Text>
            </View>
            <Pressable
              hitSlop={10}
              onPress={onClose}
              style={[
                styles.closeBtn,
                { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.closeText, { color: colors.text }]}>✕</Text>
            </Pressable>
          </View>

          {loading ? (
            <View style={styles.center}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={[styles.subtitle, { color: colors.textMuted, marginTop: 10 }]}>
                Cargando unidades físicas y reservas...
              </Text>
            </View>
          ) : data ? (
            <ScrollView
              contentContainerStyle={styles.scrollBody}
              showsVerticalScrollIndicator={false}
            >
              {/* 5 Tarjetas KPI */}
              <View style={styles.kpiGrid}>
                <View
                  style={[
                    styles.kpiCard,
                    { backgroundColor: colors.background, borderColor: colors.border },
                  ]}
                >
                  <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>
                    Total Unidades
                  </Text>
                  <Text style={[styles.kpiValue, { color: colors.text }]}>
                    {data.totalHabitaciones}
                  </Text>
                </View>
                <View
                  style={[
                    styles.kpiCard,
                    { backgroundColor: colors.successBg, borderColor: colors.success },
                  ]}
                >
                  <Text style={[styles.kpiLabel, { color: colors.success }]}>Disponibles</Text>
                  <Text style={[styles.kpiValue, { color: colors.success }]}>
                    {data.totalDisponibles}
                  </Text>
                </View>
                <View
                  style={[
                    styles.kpiCard,
                    { backgroundColor: colors.purpleBg, borderColor: colors.purple },
                  ]}
                >
                  <Text style={[styles.kpiLabel, { color: colors.purple }]}>
                    Hospedados (Check-in)
                  </Text>
                  <Text style={[styles.kpiValue, { color: colors.purple }]}>
                    {data.totalHospedadas}
                  </Text>
                </View>
                <View
                  style={[
                    styles.kpiCard,
                    { backgroundColor: colors.skyBg, borderColor: colors.sky },
                  ]}
                >
                  <Text style={[styles.kpiLabel, { color: colors.sky }]}>En Reserva</Text>
                  <Text style={[styles.kpiValue, { color: colors.sky }]}>
                    {data.totalEnReserva}
                  </Text>
                </View>
                <View
                  style={[
                    styles.kpiCard,
                    { backgroundColor: colors.warningBg, borderColor: colors.warning },
                  ]}
                >
                  <Text style={[styles.kpiLabel, { color: colors.warning }]}>En Limpieza</Text>
                  <Text style={[styles.kpiValue, { color: colors.warning }]}>
                    {data.totalEnLimpieza}
                  </Text>
                </View>
              </View>

              {/* Filtros de unidades */}
              <Text style={[styles.filterHeading, { color: colors.textMuted }]}>
                Filtrar unidades:
              </Text>
              <View style={styles.filterChipsWrap}>
                {filterOptions.map((opt) => {
                  const active = filter === opt.id;
                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() => setFilter(opt.id)}
                      style={[
                        styles.filterChip,
                        {
                          backgroundColor: active ? colors.primary : colors.background,
                          borderColor: active ? colors.primary : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.filterChipText,
                          { color: active ? '#FFFFFF' : colors.text },
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* Listado por tipología */}
              {rooms.length === 0 ? (
                <View
                  style={[
                    styles.emptyBox,
                    { backgroundColor: colors.background, borderColor: colors.border },
                  ]}
                >
                  <Text style={{ color: colors.textMuted, fontSize: 13 }}>
                    Este alojamiento todavía no tiene tipologías de habitación registradas.
                  </Text>
                </View>
              ) : (
                rooms.map((room) => {
                  const units = room.unidades ?? [];
                  const expanded = expandedIds.includes(room.productoId);
                  const disp =
                    room.disponiblesCount ??
                    units.filter((u) => u.estadoLimpieza === 'DISPONIBLE').length;
                  const hosp =
                    room.hospedadoCount ??
                    units.filter((u) => u.estadoLimpieza === 'HOSPEDADO').length;
                  const resv =
                    room.enReservaCount ??
                    units.filter((u) => u.estadoLimpieza === 'EN_RESERVA').length;
                  const limp =
                    room.enLimpiezaCount ??
                    units.filter((u) => u.estadoLimpieza === 'EN_LIMPIEZA').length;
                  const total = room.stockTotal || units.length || 1;

                  const filteredUnits: RoomUnitItem[] = units.filter((u) => {
                    if (filter === 'ALL') return true;
                    if (filter === 'OCCUPIED') {
                      return u.estadoLimpieza === 'HOSPEDADO' || u.estadoLimpieza === 'EN_RESERVA';
                    }
                    return u.estadoLimpieza === filter;
                  });

                  return (
                    <View
                      key={room.productoId}
                      style={[
                        styles.roomCard,
                        { backgroundColor: colors.background, borderColor: colors.border },
                      ]}
                    >
                      {/* Cabecera de Tipología */}
                      <View style={styles.roomHeader}>
                        <View style={{ flex: 1 }}>
                          <View style={styles.roomTitleWrap}>
                            <Text style={[styles.roomTitle, { color: colors.text }]}>
                              {room.nombreProducto}
                            </Text>
                            <Text
                              style={[
                                styles.codeTag,
                                {
                                  color: colors.textMuted,
                                  backgroundColor: colors.surface,
                                  borderColor: colors.border,
                                },
                              ]}
                            >
                              {room.productoId}
                            </Text>
                            <Text
                              style={[
                                styles.priceTag,
                                {
                                  color: colors.primary,
                                  backgroundColor: colors.surface,
                                  borderColor: colors.border,
                                },
                              ]}
                            >
                              ${Number(room.precioBaseNoche || 0).toFixed(2)}{' '}
                              {room.moneda || 'USD'} / noche
                            </Text>
                          </View>

                          <Text style={[styles.roomMeta, { color: colors.textMuted }]}>
                            🛏 {room.camas || '1 Cama Matrimonial'} · Capacidad:{' '}
                            {room.capacidadAdultos ?? 2} adultos, {room.capacidadNinos ?? 0} niños
                          </Text>

                          <View style={styles.badgesRow}>
                            {hosp > 0 ? (
                              <View
                                style={[
                                  styles.miniBadge,
                                  { backgroundColor: colors.purpleBg, borderColor: colors.purple },
                                ]}
                              >
                                <Text style={[styles.miniBadgeText, { color: colors.purple }]}>
                                  ● {hosp} en check-in
                                </Text>
                              </View>
                            ) : null}
                            {resv > 0 ? (
                              <View
                                style={[
                                  styles.miniBadge,
                                  { backgroundColor: colors.skyBg, borderColor: colors.sky },
                                ]}
                              >
                                <Text style={[styles.miniBadgeText, { color: colors.sky }]}>
                                  ● {resv} en reserva
                                </Text>
                              </View>
                            ) : null}
                            {limp > 0 ? (
                              <View
                                style={[
                                  styles.miniBadge,
                                  { backgroundColor: colors.warningBg, borderColor: colors.warning },
                                ]}
                              >
                                <Text style={[styles.miniBadgeText, { color: colors.warning }]}>
                                  ● {limp} en limpieza
                                </Text>
                              </View>
                            ) : null}
                            <View
                              style={[
                                styles.miniBadge,
                                { backgroundColor: colors.successBg, borderColor: colors.success },
                              ]}
                            >
                              <Text style={[styles.miniBadgeText, { color: colors.success }]}>
                                ● {disp} disponibles ({total} total)
                              </Text>
                            </View>
                          </View>
                        </View>

                        <Pressable
                          onPress={() => toggleExpanded(room.productoId)}
                          style={[
                            styles.expandBtn,
                            { backgroundColor: colors.surface, borderColor: colors.border },
                          ]}
                        >
                          <Text style={[styles.expandBtnText, { color: colors.text }]}>
                            {expanded ? 'Ocultar ▲' : `Ver ${total} Hab. ▼`}
                          </Text>
                        </Pressable>
                      </View>

                      {/* Unidades físicas */}
                      {expanded ? (
                        <View style={[styles.unitsSection, { borderColor: colors.border }]}>
                          <Text style={[styles.unitsHeading, { color: colors.textMuted }]}>
                            HABITACIONES FÍSICAS · {room.nombreProducto.toUpperCase()} (
                            {filteredUnits.length} DE {units.length} UNIDADES)
                          </Text>

                          {filteredUnits.length === 0 ? (
                            <Text style={{ color: colors.textMuted, fontSize: 12, paddingVertical: 8 }}>
                              No hay unidades que coincidan con este filtro.
                            </Text>
                          ) : (
                            <View style={[styles.unitsGrid, isTablet && styles.unitsGridTablet]}>
                              {filteredUnits.map((unit) => {
                                const c = getUnitColors(unit.estadoLimpieza);
                                const isOccupied =
                                  unit.estadoLimpieza === 'HOSPEDADO' ||
                                  unit.estadoLimpieza === 'EN_RESERVA';
                                const isCleaning = unit.estadoLimpieza === 'EN_LIMPIEZA';
                                const isAvailable = unit.estadoLimpieza === 'DISPONIBLE';
                                const isBooking =
                                  unit.reservaActual?.locator?.startsWith('BK') ||
                                  unit.reservaActual?.locator?.startsWith('BKG');

                                return (
                                  <View
                                    key={unit.unitId}
                                    style={[
                                      styles.unitCard,
                                      isTablet && { width: '48%' },
                                      { backgroundColor: c.bg, borderColor: c.border },
                                    ]}
                                  >
                                    <View style={styles.unitTop}>
                                      <Text style={[styles.unitNumber, { color: colors.text }]}>
                                        🏨 {unit.unitNumber}
                                      </Text>
                                      <View
                                        style={[
                                          styles.unitPill,
                                          { backgroundColor: colors.surface, borderColor: c.border },
                                        ]}
                                      >
                                        <Text style={[styles.unitPillText, { color: c.text }]}>
                                          {unit.estadoLimpieza}
                                        </Text>
                                      </View>
                                    </View>

                                    {isOccupied && unit.reservaActual ? (
                                      <View
                                        style={[
                                          styles.guestBox,
                                          {
                                            backgroundColor: colors.surface,
                                            borderColor: c.border,
                                          },
                                        ]}
                                      >
                                        <Text
                                          style={[styles.guestName, { color: colors.text }]}
                                          numberOfLines={1}
                                        >
                                          👤 {unit.reservaActual.huesped}
                                        </Text>
                                        <View style={styles.codeRow}>
                                          <Text style={[styles.unitCode, { color: c.text }]}>
                                            Código: {unit.reservaActual.locator}
                                          </Text>
                                          {isBooking ? (
                                            <Text
                                              style={[
                                                styles.bookingTag,
                                                { color: colors.sky, borderColor: colors.sky },
                                              ]}
                                            >
                                              Booking
                                            </Text>
                                          ) : null}
                                          {(unit.reservaActual.roomSlotTotal || 1) > 1 ? (
                                            <Text style={[styles.slotTag, { color: colors.primary }]}>
                                              Hab. {unit.reservaActual.roomSlotIndex}/
                                              {unit.reservaActual.roomSlotTotal}
                                            </Text>
                                          ) : null}
                                        </View>
                                        <Text style={[styles.unitDates, { color: colors.textMuted }]}>
                                          📅 {unit.reservaActual.checkin} →{' '}
                                          {unit.reservaActual.checkout}
                                          {unit.reservaActual.adultos
                                            ? ` · ${unit.reservaActual.adultos} ad.`
                                            : ''}
                                        </Text>
                                        <Text style={[styles.unitFootNote, { color: c.text }]}>
                                          {unit.estadoLimpieza === 'HOSPEDADO'
                                            ? '✓ Check-in asistido en mostrador'
                                            : 'Pendiente de check-in en mostrador'}
                                        </Text>
                                      </View>
                                    ) : isCleaning && unit.reservaActual ? (
                                      <View style={{ marginVertical: 6 }}>
                                        <Text style={{ fontSize: 11, fontWeight: '700', color: c.text }}>
                                          Check-out reciente: {unit.reservaActual.locator}
                                        </Text>
                                        <Text style={{ fontSize: 11, color: colors.textMuted }}>
                                          Ex-huésped: {unit.reservaActual.huesped}
                                        </Text>
                                      </View>
                                    ) : (
                                      <View style={{ marginVertical: 6 }}>
                                        <Text style={{ fontSize: 11, color: colors.textMuted }}>
                                          {isAvailable
                                            ? '100% limpia y lista para recibir huéspedes.'
                                            : 'Fuera de servicio operativo.'}
                                        </Text>
                                        {unit.cancelInfo ? (
                                          <Text
                                            style={{
                                              fontSize: 10,
                                              color: colors.danger,
                                              marginTop: 2,
                                            }}
                                          >
                                            Liberada por cancelación ({unit.cancelInfo.locator})
                                          </Text>
                                        ) : null}
                                      </View>
                                    )}

                                    <View style={[styles.unitActionWrap, { borderColor: colors.border }]}>
                                      {isCleaning ? (
                                        <Pressable
                                          disabled={busyId === room.productoId}
                                          onPress={() => setConfirmCleanRoom(room)}
                                          style={[
                                            styles.unitBtn,
                                            { backgroundColor: colors.warning },
                                          ]}
                                        >
                                          <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800' }}>
                                            ✨ Confirmar Limpieza
                                          </Text>
                                        </Pressable>
                                      ) : isAvailable ? (
                                        <Pressable
                                          disabled={busyId === room.productoId}
                                          onPress={() =>
                                            Alert.alert(
                                              'Solicitar limpieza preventiva',
                                              `¿Enviar "${room.nombreProducto}" a estado EN_LIMPIEZA?`,
                                              [
                                                { text: 'Cancelar', style: 'cancel' },
                                                {
                                                  text: 'Enviar a limpieza',
                                                  onPress: () =>
                                                    onSolicitarLimpieza(
                                                      data.alojamientoId,
                                                      room.productoId,
                                                    ),
                                                },
                                              ],
                                            )
                                          }
                                          style={[
                                            styles.unitBtnOutline,
                                            {
                                              backgroundColor: colors.surface,
                                              borderColor: colors.border,
                                            },
                                          ]}
                                        >
                                          <Text
                                            style={{
                                              color: colors.textMuted,
                                              fontSize: 11,
                                              fontWeight: '700',
                                            }}
                                          >
                                            ✨ Solicitar Limpieza
                                          </Text>
                                        </Pressable>
                                      ) : (
                                        <Text
                                          style={{
                                            textAlign: 'center',
                                            fontSize: 10,
                                            fontStyle: 'italic',
                                            color: colors.textMuted,
                                          }}
                                        >
                                          Habitación ocupada
                                        </Text>
                                      )}
                                    </View>
                                  </View>
                                );
                              })}
                            </View>
                          )}
                        </View>
                      ) : null}
                    </View>
                  );
                })
              )}
            </ScrollView>
          ) : null}

          {/* Footer del Modal */}
          <View style={[styles.footer, { borderColor: colors.border }]}>
            <Text style={[styles.footerNote, { color: colors.textMuted }]}>
              Al confirmar la limpieza, la habitación queda 100% disponible para futuras reservas.
            </Text>
            <Pressable
              onPress={onClose}
              style={[
                styles.closeFooterBtn,
                { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
              ]}
            >
              <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>Cerrar</Text>
            </Pressable>
          </View>
        </View>
      </View>

      {/* Modal de Confirmación de Higiene */}
      <Modal
        visible={Boolean(confirmCleanRoom)}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmCleanRoom(null)}
      >
        <View style={styles.confirmOverlay}>
          <View
            style={[
              styles.confirmBox,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.title, { color: colors.text }]}>
              Confirmar Habitación Limpia
            </Text>
            <Text style={[styles.subtitle, { color: colors.textMuted, marginTop: 6 }]}>
              ¿Confirmas la inspección física de higiene de "{confirmCleanRoom?.nombreProducto}"
              para habilitarla como DISPONIBLE y sincronizar stock?
            </Text>
            <View style={styles.confirmActions}>
              <Pressable
                onPress={() => setConfirmCleanRoom(null)}
                style={[
                  styles.closeFooterBtn,
                  { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
                ]}
              >
                <Text style={{ color: colors.text, fontWeight: '700', fontSize: 12 }}>
                  Cancelar
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  if (data && confirmCleanRoom) {
                    const prodId = confirmCleanRoom.productoId;
                    setConfirmCleanRoom(null);
                    onConfirmLimpieza(data.alojamientoId, prodId);
                  }
                }}
                style={[styles.closeFooterBtn, { backgroundColor: colors.success, borderColor: colors.success }]}
              >
                <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 12 }}>
                  ✓ Habilitar Disponible
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  sheet: {
    height: '92%',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 14,
    borderBottomWidth: 1,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  title: { fontSize: 16, fontWeight: '800', flexShrink: 1 },
  livePill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  liveText: { fontSize: 10, fontWeight: '800' },
  subtitle: { fontSize: 11, marginTop: 3 },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: { fontSize: 15, fontWeight: '800' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  scrollBody: { padding: 14, paddingBottom: 24 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  kpiCard: {
    minWidth: '30%',
    flexGrow: 1,
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    alignItems: 'center',
  },
  kpiLabel: { fontSize: 10, fontWeight: '700', textAlign: 'center' },
  kpiValue: { fontSize: 20, fontWeight: '900', marginTop: 2 },
  filterHeading: { fontSize: 11, fontWeight: '700', marginTop: 14, marginBottom: 6 },
  filterChipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 14 },
  filterChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  filterChipText: { fontSize: 11, fontWeight: '700' },
  emptyBox: { padding: 16, borderRadius: 12, borderWidth: 1 },
  roomCard: { borderRadius: 14, borderWidth: 1, overflow: 'hidden', marginBottom: 12 },
  roomHeader: { padding: 12, gap: 10 },
  roomTitleWrap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  roomTitle: { fontSize: 15, fontWeight: '800' },
  codeTag: {
    fontSize: 10,
    fontFamily: 'monospace',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  priceTag: {
    fontSize: 11,
    fontWeight: '800',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  roomMeta: { fontSize: 11, marginTop: 4 },
  badgesRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  miniBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, borderWidth: 1 },
  miniBadgeText: { fontSize: 10, fontWeight: '800' },
  expandBtn: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
    borderWidth: 1,
  },
  expandBtnText: { fontSize: 12, fontWeight: '700' },
  unitsSection: { padding: 12, borderTopWidth: 1, gap: 8 },
  unitsHeading: { fontSize: 10, fontWeight: '800', letterSpacing: 0.4 },
  unitsGrid: { gap: 8 },
  unitsGridTablet: { flexDirection: 'row', flexWrap: 'wrap' },
  unitCard: { borderRadius: 12, borderWidth: 1, padding: 10 },
  unitTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  unitNumber: { fontSize: 13, fontWeight: '800' },
  unitPill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, borderWidth: 1 },
  unitPillText: { fontSize: 9, fontWeight: '800' },
  guestBox: { borderRadius: 9, borderWidth: 1, padding: 8, marginBottom: 8 },
  guestName: { fontSize: 12, fontWeight: '800' },
  codeRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 5, marginTop: 3 },
  unitCode: { fontSize: 11, fontFamily: 'monospace', fontWeight: '700' },
  bookingTag: {
    fontSize: 9,
    fontWeight: '800',
    borderWidth: 1,
    paddingHorizontal: 5,
    borderRadius: 4,
  },
  slotTag: { fontSize: 10, fontWeight: '800' },
  unitDates: { fontSize: 11, marginTop: 3 },
  unitFootNote: { fontSize: 10, fontWeight: '700', marginTop: 3 },
  unitActionWrap: { paddingTop: 8, borderTopWidth: 1 },
  unitBtn: { borderRadius: 8, paddingVertical: 7, alignItems: 'center' },
  unitBtnOutline: { borderRadius: 8, borderWidth: 1, paddingVertical: 7, alignItems: 'center' },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    padding: 12,
    borderTopWidth: 1,
  },
  footerNote: { flex: 1, fontSize: 10 },
  closeFooterBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 9,
    borderWidth: 1,
  },
  confirmOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    padding: 20,
  },
  confirmBox: { borderRadius: 16, borderWidth: 1, padding: 18 },
  confirmActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 16 },
});
