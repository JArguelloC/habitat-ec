import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { AppColors } from '../config';
import {
  actualizarAlojamientoAdmin,
  getWizardCatalogos,
  mensajeDeError,
} from '../api/client';
import { useTheme } from '../context/ThemeContext';
import AddressMapPicker from './AddressMapPicker';
import type {
  ActualizarAlojamientoPayload,
  CiudadCatalogoOpt,
  HostPropertyItem,
  TipoCatalogoOpt,
} from '../types';

interface Props {
  visible: boolean;
  alojamiento: HostPropertyItem | null;
  onClose: () => void;
  onSaved: (mensaje: string) => void;
}

const DEFAULT_LAT = '-0.180653';
const DEFAULT_LON = '-78.467834';

export default function EditarAlojamientoModal({
  visible,
  alojamiento,
  onClose,
  onSaved,
}: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [loadingCats, setLoadingCats] = useState(false);
  const [ciudades, setCiudades] = useState<CiudadCatalogoOpt[]>([]);
  const [tipos, setTipos] = useState<TipoCatalogoOpt[]>([]);

  const [titulo, setTitulo] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [direccion, setDireccion] = useState('');
  const [ciudadId, setCiudadId] = useState<number>(0);
  const [tipoId, setTipoId] = useState<number>(0);
  const [latitud, setLatitud] = useState(DEFAULT_LAT);
  const [longitud, setLongitud] = useState(DEFAULT_LON);
  const [isAddressVerified, setIsAddressVerified] = useState(true);
  const [precioBaseNoche, setPrecioBaseNoche] = useState('');
  const [horaCheckin, setHoraCheckin] = useState('14:00');
  const [horaCheckout, setHoraCheckout] = useState('11:00');
  const [estadoOperativo, setEstadoOperativo] = useState<'PUBLICADO' | 'PAUSADO'>('PUBLICADO');

  const [pickerMode, setPickerMode] = useState<'ciudad' | 'tipo' | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!visible || !alojamiento) return;
    setErrorMsg(null);
    setTitulo(alojamiento.titulo || '');
    setDescripcion(alojamiento.descripcion || '');
    setDireccion(alojamiento.direccion || '');
    setLatitud(
      alojamiento.latitud !== undefined && alojamiento.latitud !== null
        ? String(alojamiento.latitud)
        : DEFAULT_LAT,
    );
    setLongitud(
      alojamiento.longitud !== undefined && alojamiento.longitud !== null
        ? String(alojamiento.longitud)
        : DEFAULT_LON,
    );
    setIsAddressVerified(Boolean(alojamiento.direccion));
    const precioNum = Number(alojamiento.precioBaseNoche || 0);
    setPrecioBaseNoche(precioNum > 0 ? String(precioNum) : '');
    setHoraCheckin(String(alojamiento.horaCheckin || '14:00').slice(0, 5));
    setHoraCheckout(String(alojamiento.horaCheckout || '11:00').slice(0, 5));
    const estadoUpper = String(alojamiento.estadoOperativo || 'PUBLICADO').toUpperCase();
    setEstadoOperativo(estadoUpper === 'PAUSADO' || !alojamiento.activo ? 'PAUSADO' : 'PUBLICADO');
    setCiudadId(alojamiento.ciudadId || 0);
    setTipoId(alojamiento.tipoId || 0);
  }, [visible, alojamiento]);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    async function loadCats() {
      if (ciudades.length > 0 && tipos.length > 0) return;
      setLoadingCats(true);
      try {
        const res = await getWizardCatalogos();
        if (!active) return;
        setCiudades(res.ciudades);
        setTipos(res.tipos);
      } catch (e) {
        if (active) setErrorMsg(mensajeDeError(e));
      } finally {
        if (active) setLoadingCats(false);
      }
    }
    void loadCats();
    return () => {
      active = false;
    };
  }, [visible, ciudades.length, tipos.length]);

  useEffect(() => {
    if (!alojamiento) return;
    if (ciudadId === 0 && ciudades.length > 0) {
      const matched = ciudades.find(
        (c) => c.nombre.toLowerCase() === String(alojamiento.ciudad || '').toLowerCase(),
      );
      if (matched) setCiudadId(matched.ciudad_id);
    }
    if (tipoId === 0 && tipos.length > 0) {
      const matched = tipos.find(
        (t) =>
          t.nombre.toLowerCase() === String(alojamiento.tipo || '').toLowerCase() ||
          t.codigo.toLowerCase() === String(alojamiento.tipo || '').toLowerCase(),
      );
      if (matched) setTipoId(matched.tipo_id);
    }
  }, [alojamiento, ciudades, tipos, ciudadId, tipoId]);

  const selectedCity = useMemo(
    () => ciudades.find((c) => c.ciudad_id === ciudadId),
    [ciudades, ciudadId],
  );
  const selectedTipo = useMemo(
    () => tipos.find((t) => t.tipo_id === tipoId),
    [tipos, tipoId],
  );

  function handleSelectCiudad(c: CiudadCatalogoOpt) {
    setCiudadId(c.ciudad_id);
    setPickerMode(null);
    if (c.latitud !== undefined && c.longitud !== undefined) {
      setLatitud(String(c.latitud));
      setLongitud(String(c.longitud));
      setIsAddressVerified(false);
    }
  }

  async function handleGuardar() {
    if (!alojamiento || saving) return;
    setErrorMsg(null);

    if (titulo.trim().length < 5) {
      setErrorMsg('El título debe tener al menos 5 caracteres.');
      return;
    }
    if (descripcion.trim().length < 15) {
      setErrorMsg('La descripción debe tener al menos 15 caracteres.');
      return;
    }
    if (direccion.trim().length < 5) {
      setErrorMsg('La dirección física debe tener al menos 5 caracteres.');
      return;
    }
    const parsedPrecio = Number(precioBaseNoche);
    if (!Number.isFinite(parsedPrecio) || parsedPrecio <= 0) {
      setErrorMsg('Ingresa un precio base por noche válido mayor a 0.');
      return;
    }

    const payload: ActualizarAlojamientoPayload = {
      titulo: titulo.trim(),
      descripcion: descripcion.trim(),
      direccion: direccion.trim(),
      precioBaseNoche: parsedPrecio,
      estadoOperativo,
      activo: estadoOperativo === 'PUBLICADO',
    };

    if (ciudadId > 0) payload.ciudadId = ciudadId;
    if (tipoId > 0) payload.tipoId = tipoId;
    const latNum = Number(latitud);
    const lonNum = Number(longitud);
    if (Number.isFinite(latNum) && Number.isFinite(lonNum)) {
      payload.latitud = latNum;
      payload.longitud = lonNum;
    }
    if (/^\d{2}:\d{2}/.test(horaCheckin.trim())) {
      payload.horaCheckin = horaCheckin.trim().slice(0, 5);
    }
    if (/^\d{2}:\d{2}/.test(horaCheckout.trim())) {
      payload.horaCheckout = horaCheckout.trim().slice(0, 5);
    }

    setSaving(true);
    try {
      await actualizarAlojamientoAdmin(alojamiento.alojamientoId, payload);
      onSaved(`Alojamiento "${titulo.trim()}" actualizado correctamente.`);
    } catch (e) {
      const msg = mensajeDeError(e);
      setErrorMsg(msg);
      Alert.alert('No se pudo actualizar', msg);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.eyebrow}>EDITAR ALOJAMIENTO</Text>
              <Text style={styles.title} numberOfLines={1}>
                {alojamiento?.titulo || 'Editar alojamiento'}
              </Text>
            </View>
            <Pressable style={styles.closeBtn} onPress={onClose} disabled={saving}>
              <Text style={styles.closeBtnText}>Cerrar</Text>
            </Pressable>
          </View>

          {loadingCats ? (
            <View style={styles.center}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={styles.muted}>Cargando catálogos...</Text>
            </View>
          ) : (
            <ScrollView
              contentContainerStyle={styles.body}
              keyboardShouldPersistTaps="handled"
            >
              {errorMsg ? (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{errorMsg}</Text>
                </View>
              ) : null}

              <Text style={styles.label}>Título del alojamiento *</Text>
              <TextInput
                style={styles.input}
                value={titulo}
                onChangeText={setTitulo}
                placeholder="Mínimo 5 caracteres"
                placeholderTextColor={colors.textMuted}
              />

              <Text style={styles.label}>Tipología oficial</Text>
              <Pressable style={styles.selectBtn} onPress={() => setPickerMode('tipo')}>
                <Text style={styles.selectText}>
                  {selectedTipo ? selectedTipo.nombre : alojamiento?.tipo || 'Seleccionar tipo'}
                </Text>
                <Text style={styles.chevron}>▾</Text>
              </Pressable>

              <Text style={styles.label}>Descripción detallada *</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={descripcion}
                onChangeText={setDescripcion}
                multiline
                placeholder="Mínimo 15 caracteres..."
                placeholderTextColor={colors.textMuted}
              />

              <Text style={styles.label}>Ciudad / Destino</Text>
              <Pressable style={styles.selectBtn} onPress={() => setPickerMode('ciudad')}>
                <Text style={styles.selectText}>
                  {selectedCity
                    ? `${selectedCity.nombre}${selectedCity.provincia ? ` (${selectedCity.provincia})` : ''}`
                    : alojamiento?.ciudad || 'Seleccionar ciudad'}
                </Text>
                <Text style={styles.chevron}>▾</Text>
              </Pressable>

              <AddressMapPicker
                direccion={direccion}
                onDireccionChange={setDireccion}
                ciudadNombre={selectedCity?.nombre || alojamiento?.ciudad}
                latitud={latitud}
                longitud={longitud}
                onCoordinatesChange={(lat, lon) => {
                  setLatitud(lat);
                  setLongitud(lon);
                }}
                isVerified={isAddressVerified}
                onVerificationChange={(verified) => setIsAddressVerified(verified)}
              />

              <View style={styles.rowFlex}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Tarifa base / noche (US$) *</Text>
                  <TextInput
                    style={styles.input}
                    value={precioBaseNoche}
                    onChangeText={setPrecioBaseNoche}
                    keyboardType="decimal-pad"
                    placeholder="85"
                    placeholderTextColor={colors.textMuted}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Estado operativo</Text>
                  <View style={styles.stateSwitchRow}>
                    {(['PUBLICADO', 'PAUSADO'] as const).map((est) => (
                      <Pressable
                        key={est}
                        onPress={() => setEstadoOperativo(est)}
                        style={[
                          styles.stateChip,
                          estadoOperativo === est && styles.stateChipActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.stateChipText,
                            estadoOperativo === est && styles.stateChipTextActive,
                          ]}
                        >
                          {est === 'PUBLICADO' ? 'Publicado' : 'Pausado'}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              </View>

              <View style={styles.rowFlex}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Check-in (24h)</Text>
                  <TextInput
                    style={styles.input}
                    value={horaCheckin}
                    onChangeText={setHoraCheckin}
                    placeholder="14:00"
                    placeholderTextColor={colors.textMuted}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Check-out (24h)</Text>
                  <TextInput
                    style={styles.input}
                    value={horaCheckout}
                    onChangeText={setHoraCheckout}
                    placeholder="11:00"
                    placeholderTextColor={colors.textMuted}
                  />
                </View>
              </View>
            </ScrollView>
          )}

          <View style={styles.footer}>
            <Pressable style={styles.secondaryBtn} onPress={onClose} disabled={saving}>
              <Text style={styles.secondaryBtnText}>Cancelar</Text>
            </Pressable>
            <Pressable
              style={[styles.primaryBtn, saving && { opacity: 0.6 }]}
              onPress={() => void handleGuardar()}
              disabled={saving || loadingCats}
            >
              <Text style={styles.primaryBtnText}>
                {saving ? 'Guardando...' : 'Guardar Cambios'}
              </Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>

      {/* Selector modal interno de Ciudad o Tipología */}
      <Modal
        visible={pickerMode !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPickerMode(null)}
      >
        <View style={styles.pickerOverlay}>
          <View style={styles.pickerCard}>
            <View style={styles.pickerHeader}>
              <Text style={styles.pickerTitle}>
                {pickerMode === 'ciudad' ? 'Selecciona una ciudad' : 'Selecciona una tipología'}
              </Text>
              <Pressable onPress={() => setPickerMode(null)}>
                <Text style={styles.closeBtnText}>Cerrar</Text>
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 340 }}>
              {pickerMode === 'ciudad'
                ? ciudades.map((c) => (
                    <Pressable
                      key={c.ciudad_id}
                      style={[
                        styles.pickerOpt,
                        c.ciudad_id === ciudadId && styles.pickerOptActive,
                      ]}
                      onPress={() => handleSelectCiudad(c)}
                    >
                      <Text
                        style={[
                          styles.pickerOptText,
                          c.ciudad_id === ciudadId && styles.pickerOptTextActive,
                        ]}
                      >
                        {c.nombre}
                        {c.provincia ? ` (${c.provincia})` : ''}
                      </Text>
                    </Pressable>
                  ))
                : tipos.map((t) => (
                    <Pressable
                      key={t.tipo_id}
                      style={[
                        styles.pickerOpt,
                        t.tipo_id === tipoId && styles.pickerOptActive,
                      ]}
                      onPress={() => {
                        setTipoId(t.tipo_id);
                        setPickerMode(null);
                      }}
                    >
                      <Text
                        style={[
                          styles.pickerOptText,
                          t.tipo_id === tipoId && styles.pickerOptTextActive,
                        ]}
                      >
                        {t.nombre}
                      </Text>
                    </Pressable>
                  ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </Modal>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.62)',
      justifyContent: 'flex-end',
    },
    sheet: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: 18,
      borderTopRightRadius: 18,
      maxHeight: '92%',
      borderWidth: 1,
      borderColor: colors.border,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 16,
      paddingVertical: 14,
      borderBottomWidth: 1,
      borderColor: colors.border,
    },
    eyebrow: { fontSize: 11, fontWeight: '800', color: colors.secondary },
    title: { fontSize: 16, fontWeight: '800', color: colors.text, marginTop: 2 },
    closeBtn: {
      backgroundColor: colors.surfaceMuted,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.border,
    },
    closeBtnText: { fontSize: 12, fontWeight: '700', color: colors.primary },
    center: { padding: 32, alignItems: 'center', gap: 10 },
    muted: { fontSize: 12, color: colors.textMuted },
    body: { padding: 16, gap: 6, paddingBottom: 24 },
    errorBox: { backgroundColor: colors.dangerBg, borderRadius: 10, padding: 10 },
    errorText: { color: colors.danger, fontSize: 12, fontWeight: '700' },
    label: { fontSize: 12, fontWeight: '700', color: colors.textMuted, marginTop: 8 },
    input: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 9,
      marginTop: 4,
      fontSize: 14,
      color: colors.text,
      backgroundColor: colors.background,
    },
    textArea: { minHeight: 82, textAlignVertical: 'top' },
    selectBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
      marginTop: 4,
      backgroundColor: colors.background,
    },
    selectText: { fontSize: 14, color: colors.text, flex: 1 },
    chevron: { fontSize: 14, color: colors.textMuted, marginLeft: 8 },
    rowFlex: { flexDirection: 'row', gap: 10, marginTop: 4 },
    stateSwitchRow: { flexDirection: 'row', gap: 6, marginTop: 4 },
    stateChip: {
      flex: 1,
      paddingVertical: 9,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
      alignItems: 'center',
    },
    stateChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
    stateChipText: { fontSize: 12, fontWeight: '700', color: colors.text },
    stateChipTextActive: { color: '#FFFFFF' },
    footer: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      gap: 10,
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderTopWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    primaryBtn: {
      backgroundColor: colors.primary,
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderRadius: 10,
    },
    primaryBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
    secondaryBtn: {
      backgroundColor: colors.surfaceMuted,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
    },
    secondaryBtnText: { color: colors.text, fontWeight: '700', fontSize: 13 },
    pickerOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.6)',
      justifyContent: 'center',
      padding: 20,
    },
    pickerCard: {
      backgroundColor: colors.surface,
      borderRadius: 14,
      padding: 14,
      borderWidth: 1,
      borderColor: colors.border,
    },
    pickerHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 10,
    },
    pickerTitle: { fontSize: 15, fontWeight: '800', color: colors.text },
    pickerOpt: {
      paddingVertical: 10,
      paddingHorizontal: 12,
      borderRadius: 8,
      marginBottom: 4,
    },
    pickerOptActive: { backgroundColor: colors.primary },
    pickerOptText: { fontSize: 14, color: colors.text, fontWeight: '600' },
    pickerOptTextActive: { color: '#FFFFFF', fontWeight: '700' },
  });
