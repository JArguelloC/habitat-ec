import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { AppColors } from '../config';
import { useTheme } from '../context/ThemeContext';
import AddressMapPicker from '../components/AddressMapPicker';
import {
  agregarCuentaBancariaAdmin,
  agregarFotosAlojamientoAdmin,
  asignarFacilidadesAdmin,
  asignarReglasAdmin,
  configurarContratos5FNAdmin,
  crearAlojamientoAdmin,
  crearProductoHabitacionAdmin,
  getWizardCatalogos,
  mensajeDeError,
} from '../api/client';
import type {
  CiudadCatalogoOpt,
  CrearCuentaBancariaPayload,
  FacilidadCatalogoOpt,
  PlanAlimenticioOpt,
  ReglaCatalogoOpt,
  TipoCatalogoOpt,
} from '../types';
import type { RootStackParamList } from '../navigation/AppNavigator';

type Props = NativeStackScreenProps<RootStackParamList, 'CrearAlojamientoWizard'>;

const BANCOS_ECUADOR: Array<{
  code: CrearCuentaBancariaPayload['banco'];
  label: string;
}> = [
  { code: 'BANCO_PICHINCHA', label: 'Banco Pichincha' },
  { code: 'BANCO_GUAYAQUIL', label: 'Banco Guayaquil' },
  { code: 'BANCO_PACIFICO', label: 'Banco del Pacífico' },
  { code: 'PRODUBANCO', label: 'Produbanco' },
  { code: 'BANCO_INTERNACIONAL', label: 'Banco Internacional' },
];

const CAMAS_PRESETS = [
  '1 cama doble grande',
  '1 Cama Matrimonial (2 plazas)',
  '1 Cama King Size',
  '1 Cama Queen Size',
  '2 Camas Individuales (Twin)',
  '1 Cama Matrimonial + 1 Cama Individual',
  '1 Cama Matrimonial + 1 Litera',
  '2 Literas (4 camas individuales)',
  '1 Cama Queen + 1 Sofá Cama',
  'OTRA',
];

const CANALES_5FN = [
  { id: 1, label: 'Marketplace Oficial Hábitat EC' },
  { id: 2, label: 'Canal Aliados Turísticos (Booking B2B)' },
];

const POLITICAS_5FN = [
  { id: 1, label: 'Cancelación Gratuita (100% reembolsable)' },
  { id: 2, label: 'Reembolso Parcial (50% reembolsable)' },
  { id: 3, label: 'Tarifa Promocional No Reembolsable' },
];

const FOTOS_SUGERIDAS = [
  'https://images.unsplash.com/photo-1587061949409-02df41d5e562?auto=format&fit=crop&w=1000&q=80',
  'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=1000&q=80',
  'https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=1000&q=80',
];

type PickerKind =
  | null
  | 'tipo'
  | 'ciudad'
  | 'plan'
  | 'cama'
  | 'canal'
  | 'politica'
  | 'banco'
  | 'tipoCuenta';

interface AddedProductSummary {
  codigo: string;
  nombre: string;
  stock: number;
  precio: number;
  camas: string;
}

export default function CrearAlojamientoWizardScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { width } = useWindowDimensions();
  const isNarrow = width < 400;
  const isTablet = width >= 640;

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [loadingCatalogs, setLoadingCatalogs] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [createdAlojamientoId, setCreatedAlojamientoId] = useState<number | null>(null);
  const [activePicker, setActivePicker] = useState<PickerKind>(null);

  // Catálogos del backend
  const [ciudades, setCiudades] = useState<CiudadCatalogoOpt[]>([]);
  const [tipos, setTipos] = useState<TipoCatalogoOpt[]>([]);
  const [facilidades, setFacilidades] = useState<FacilidadCatalogoOpt[]>([]);
  const [reglas, setReglas] = useState<ReglaCatalogoOpt[]>([]);
  const [planes, setPlanes] = useState<PlanAlimenticioOpt[]>([]);

  // Paso 1: Información general
  const [titulo, setTitulo] = useState('');
  const [tipoId, setTipoId] = useState<number>(1);
  const [descripcion, setDescripcion] = useState('');
  const [ciudadId, setCiudadId] = useState<number>(0);
  const [direccion, setDireccion] = useState('');
  const [latitud, setLatitud] = useState('-0.180653');
  const [longitud, setLongitud] = useState('-78.467834');
  const [isMapVerified, setIsMapVerified] = useState(false);
  const [horaCheckin, setHoraCheckin] = useState('14:00');
  const [horaCheckout, setHoraCheckout] = useState('11:00');

  // Paso 2: Fotos, facilidades eco y reglas
  const [fotoUrlInput, setFotoUrlInput] = useState('');
  const [fotosUrls, setFotosUrls] = useState<string[]>([]);
  const [selectedFacilidades, setSelectedFacilidades] = useState<number[]>([]);
  const [selectedReglas, setSelectedReglas] = useState<number[]>([]);

  // Paso 3: Habitaciones y stock
  const [nombreProducto, setNombreProducto] = useState('');
  const [planId, setPlanId] = useState<number>(1);
  const [stockTotalHab, setStockTotalHab] = useState('2');
  const [capAdultosHab, setCapAdultosHab] = useState('2');
  const [capNinosHab, setCapNinosHab] = useState('0');
  const [precioHabUsd, setPrecioHabUsd] = useState('85.00');
  const [camaPreset, setCamaPreset] = useState('1 cama doble grande');
  const [camaPersonalizada, setCamaPersonalizada] = useState('');
  const [addedProducts, setAddedProducts] = useState<AddedProductSummary[]>([]);

  // Paso 4: Políticas 5FN y cuentas bancarias
  const [canalId, setCanalId] = useState<number>(1);
  const [politicaId, setPoliticaId] = useState<number>(1);
  const [banco, setBanco] = useState<CrearCuentaBancariaPayload['banco']>('BANCO_PICHINCHA');
  const [tipoCuenta, setTipoCuenta] =
    useState<CrearCuentaBancariaPayload['tipoCuenta']>('AHORROS');
  const [numeroCuenta, setNumeroCuenta] = useState('');
  const [nombreTitular, setNombreTitular] = useState('');
  const [identificacionTitular, setIdentificacionTitular] = useState('');
  const [cuentasCount, setCuentasCount] = useState(0);

  const cargarCatalogos = useCallback(async () => {
    setLoadingCatalogs(true);
    try {
      const cat = await getWizardCatalogos();
      setCiudades(cat.ciudades);
      setTipos(cat.tipos);
      setFacilidades(cat.facilidades);
      setReglas(cat.reglas);
      setPlanes(cat.planes);

      if (cat.tipos.length > 0) setTipoId(Number(cat.tipos[0].tipo_id));
      if (cat.planes.length > 0) setPlanId(Number(cat.planes[0].plan_id));
      if (cat.ciudades.length > 0) {
        const c0 = cat.ciudades[0];
        setCiudadId(Number(c0.ciudad_id));
        if (c0.latitud != null) setLatitud(String(c0.latitud));
        if (c0.longitud != null) setLongitud(String(c0.longitud));
      }
    } catch (e) {
      Alert.alert('Error cargando catálogos', mensajeDeError(e));
    } finally {
      setLoadingCatalogs(false);
    }
  }, []);

  useEffect(() => {
    void cargarCatalogos();
  }, [cargarCatalogos]);

  const selectedTipo = tipos.find((t) => Number(t.tipo_id) === Number(tipoId));
  const selectedCiudad = ciudades.find((c) => Number(c.ciudad_id) === Number(ciudadId));
  const selectedPlan = planes.find((p) => Number(p.plan_id) === Number(planId));

  // -------------------- HANDLERS POR PASO --------------------

  async function handleStep1Submit() {
    if (submitting) return;
    if (titulo.trim().length < 5) {
      Alert.alert('Paso 1', 'El título comercial debe tener al menos 5 caracteres.');
      return;
    }
    if (descripcion.trim().length < 15) {
      Alert.alert('Paso 1', 'La descripción detallada debe tener al menos 15 caracteres.');
      return;
    }
    if (!ciudadId) {
      Alert.alert('Paso 1', 'Selecciona una ciudad / destino.');
      return;
    }
    if (direccion.trim().length < 5) {
      Alert.alert('Paso 1', 'Ingresa una dirección física válida (mínimo 5 caracteres).');
      return;
    }

    setSubmitting(true);
    try {
      const latNum = Number(latitud);
      const lngNum = Number(longitud);
      const res = await crearAlojamientoAdmin({
        ciudadId: Number(ciudadId),
        tipoId: Number(tipoId),
        titulo: titulo.trim(),
        descripcion: descripcion.trim(),
        direccion: direccion.trim(),
        latitud: Number.isFinite(latNum) ? latNum : undefined,
        longitud: Number.isFinite(lngNum) ? lngNum : undefined,
        horaCheckin: horaCheckin.trim() || '14:00',
        horaCheckout: horaCheckout.trim() || '11:00',
      });
      const newId = Number(res.alojamiento.alojamientoId);
      setCreatedAlojamientoId(newId);
      setStep(2);
    } catch (e) {
      Alert.alert('Error en Paso 1', mensajeDeError(e));
    } finally {
      setSubmitting(false);
    }
  }

  function agregarFotoUrl(urlRaw: string) {
    const clean = urlRaw.trim();
    if (!clean.startsWith('http://') && !clean.startsWith('https://')) {
      Alert.alert('URL inválida', 'La imagen debe comenzar con http:// o https://');
      return;
    }
    if (!fotosUrls.includes(clean)) {
      setFotosUrls((prev) => [...prev, clean]);
    }
    setFotoUrlInput('');
  }

  function toggleFacilidad(id: number) {
    setSelectedFacilidades((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  function toggleRegla(id: number) {
    setSelectedReglas((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  async function handleStep2Submit() {
    if (!createdAlojamientoId || submitting) return;
    if (fotosUrls.length === 0) {
      Alert.alert('Fotos requeridas', 'Agrega al menos una fotografía HTTPS antes de continuar.');
      return;
    }
    setSubmitting(true);
    try {
      await agregarFotosAlojamientoAdmin(createdAlojamientoId, fotosUrls);
      if (selectedFacilidades.length > 0) {
        await asignarFacilidadesAdmin(createdAlojamientoId, selectedFacilidades);
      }
      if (selectedReglas.length > 0) {
        await asignarReglasAdmin(createdAlojamientoId, selectedReglas);
      }
      setStep(3);
    } catch (e) {
      Alert.alert('Error en Paso 2', mensajeDeError(e));
    } finally {
      setSubmitting(false);
    }
  }

  async function persistCurrentRoom(): Promise<boolean> {
    if (!createdAlojamientoId) return false;
    const stock = Number(stockTotalHab);
    const capAd = Number(capAdultosHab);
    const capNi = Number(capNinosHab || 0);
    const precio = Number(precioHabUsd);
    const camas =
      camaPreset === 'OTRA'
        ? camaPersonalizada.trim() || '1 Cama Matrimonial (2 plazas)'
        : camaPreset;

    if (nombreProducto.trim().length < 3) {
      Alert.alert('Paso 3', 'Ingresa el nombre de la habitación (mín. 3 caracteres).');
      return false;
    }
    if (!Number.isInteger(stock) || stock < 1) {
      Alert.alert('Paso 3', 'El stock de habitaciones debe ser al menos 1.');
      return false;
    }
    if (!Number.isInteger(capAd) || capAd < 1) {
      Alert.alert('Paso 3', 'La capacidad de adultos debe ser al menos 1.');
      return false;
    }
    if (!Number.isFinite(precio) || precio <= 0) {
      Alert.alert('Paso 3', 'El precio por noche debe ser mayor a 0 USD.');
      return false;
    }

    setSubmitting(true);
    try {
      const rnd = Math.floor(10 + Math.random() * 90);
      const productoId = `PROD-${createdAlojamientoId}-${Date.now().toString().slice(-5)}${rnd}`;
      await crearProductoHabitacionAdmin(createdAlojamientoId, {
        productoId,
        planId: Number(planId || 1),
        nombreProducto: nombreProducto.trim(),
        capacidadAdultos: capAd,
        capacidadNinos: Math.max(0, capNi),
        cantidadCuartosInventario: stock,
        precioBaseNoche: precio,
        camas,
        activo: true,
      });

      setAddedProducts((prev) => [
        ...prev,
        {
          codigo: productoId,
          nombre: nombreProducto.trim(),
          stock,
          precio,
          camas,
        },
      ]);
      setNombreProducto('');
      return true;
    } catch (e) {
      Alert.alert('Error al guardar habitación', mensajeDeError(e));
      return false;
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAddRoomOnly() {
    const ok = await persistCurrentRoom();
    if (ok) {
      Alert.alert('Habitación agregada', 'Puedes añadir otra habitación o continuar al Paso 4.');
    }
  }

  async function handleStep3Continue() {
    if (submitting) return;
    const hasDraft = nombreProducto.trim().length > 0;
    if (hasDraft) {
      const ok = await persistCurrentRoom();
      if (!ok) return;
    } else if (addedProducts.length === 0) {
      Alert.alert('Paso 3', 'Registra al menos un tipo de habitación antes de pasar al Paso 4.');
      return;
    }
    setStep(4);
  }

  async function handleAgregarCuentaBancaria(): Promise<boolean> {
    if (!createdAlojamientoId) return false;
    if (
      numeroCuenta.trim().length < 5 ||
      nombreTitular.trim().length < 3 ||
      identificacionTitular.trim().length < 10
    ) {
      Alert.alert(
        'Cuenta Bancaria',
        'Completa número de cuenta (mín. 5 dígitos), titular (mín. 3) y cédula/RUC (mín. 10).',
      );
      return false;
    }
    setSubmitting(true);
    try {
      await agregarCuentaBancariaAdmin(createdAlojamientoId, {
        banco,
        tipoCuenta,
        numeroCuenta: numeroCuenta.trim(),
        nombreTitular: nombreTitular.trim(),
        identificacionTitular: identificacionTitular.trim(),
      });
      setCuentasCount((c) => c + 1);
      setNumeroCuenta('');
      setNombreTitular('');
      setIdentificacionTitular('');
      return true;
    } catch (e) {
      Alert.alert('Error en Cuenta Bancaria', mensajeDeError(e));
      return false;
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStep4Finish() {
    if (!createdAlojamientoId || submitting) return;

    // Si dejó datos bancarios escritos sin tocar "+ Agregar Cuenta", guardarlos igual que Web
    if (
      numeroCuenta.trim().length >= 5 &&
      nombreTitular.trim().length >= 3 &&
      identificacionTitular.trim().length >= 10
    ) {
      const okBank = await handleAgregarCuentaBancaria();
      if (!okBank) return;
    }

    setSubmitting(true);
    try {
      await configurarContratos5FNAdmin(
        createdAlojamientoId,
        [Number(canalId)],
        [Number(politicaId)],
      );
      Alert.alert(
        '¡Alojamiento Publicado!',
        `El alojamiento #${createdAlojamientoId} quedó publicado con habitaciones, políticas 5FN y configuración lista.`,
        [{ text: 'Volver al Panel', onPress: () => navigation.goBack() }],
      );
    } catch (e) {
      Alert.alert('Error al publicar', mensajeDeError(e));
    } finally {
      setSubmitting(false);
    }
  }

  if (loadingCatalogs) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.muted}>Cargando catálogos oficiales de Ecuador...</Text>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* Barra de progreso de 4 pasos responsiva */}
      <View style={styles.stepperWrap}>
        {(
          [
            [1, '1. General'],
            [2, '2. Fotos/Eco'],
            [3, '3. Habitaciones'],
            [4, '4. Políticas'],
          ] as Array<[1 | 2 | 3 | 4, string]>
        ).map(([idx, label]) => {
          const active = step === idx;
          const done = step > idx;
          return (
            <View
              key={idx}
              style={[
                styles.stepPill,
                active && styles.stepPillActive,
                done && styles.stepPillDone,
              ]}
            >
              <Text
                numberOfLines={1}
                style={[
                  styles.stepPillText,
                  (active || done) && { color: '#FFFFFF' },
                ]}
              >
                {done ? `✓ ${label.slice(3)}` : label}
              </Text>
            </View>
          );
        })}
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContainer,
          isTablet && { alignSelf: 'center', width: '100%', maxWidth: 680 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        {/* ================= PASO 1: INFORMACIÓN GENERAL ================= */}
        {step === 1 ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Paso 1 · Información General</Text>
            <Text style={styles.muted}>
              Define nombre, tipología, ciudad PostGIS y horarios de recepción.
            </Text>

            <View style={[styles.rowFlex, isNarrow && styles.colFlex]}>
              <View style={{ flex: 2 }}>
                <Text style={styles.label}>Título comercial *</Text>
                <TextInput
                  style={styles.input}
                  value={titulo}
                  onChangeText={setTitulo}
                  placeholder="Ej. Mindo CloudForest Lodge"
                  maxLength={100}
                  placeholderTextColor={colors.textMuted}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Tipología oficial *</Text>
                <Pressable
                  style={styles.selectBox}
                  onPress={() => setActivePicker('tipo')}
                >
                  <Text style={styles.selectText} numberOfLines={1}>
                    {selectedTipo ? selectedTipo.nombre : 'Seleccionar'}
                  </Text>
                  <Text style={styles.chevron}>▾</Text>
                </Pressable>
              </View>
            </View>

            <Text style={styles.label}>
              Descripción detallada * ({descripcion.trim().length}/500)
            </Text>
            <TextInput
              style={[styles.input, { minHeight: 84, textAlignVertical: 'top' }]}
              value={descripcion}
              onChangeText={setDescripcion}
              multiline
              maxLength={500}
              placeholder="Describe el entorno natural, servicios incluidos y experiencia..."
              placeholderTextColor={colors.textMuted}
            />

            <Text style={styles.label}>Ciudad / Destino *</Text>
            <Pressable
              style={styles.selectBox}
              onPress={() => setActivePicker('ciudad')}
            >
              <Text style={styles.selectText} numberOfLines={1}>
                {selectedCiudad
                  ? `${selectedCiudad.nombre}${selectedCiudad.provincia ? ` (${selectedCiudad.provincia})` : ''}`
                  : 'Seleccione una ciudad'}
              </Text>
              <Text style={styles.chevron}>▾</Text>
            </Pressable>

            <AddressMapPicker
              direccion={direccion}
              onDireccionChange={setDireccion}
              ciudadNombre={selectedCiudad?.nombre || 'Quito'}
              latitud={latitud}
              longitud={longitud}
              onCoordinatesChange={(lat, lon) => {
                setLatitud(lat);
                setLongitud(lon);
              }}
              isVerified={isMapVerified}
              onVerificationChange={(verified) => setIsMapVerified(verified)}
            />

            <View style={[styles.rowFlex, isNarrow && styles.colFlex]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Latitud (PostGIS)</Text>
                <TextInput
                  style={styles.input}
                  value={latitud}
                  onChangeText={setLatitud}
                  keyboardType="numbers-and-punctuation"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Longitud (PostGIS)</Text>
                <TextInput
                  style={styles.input}
                  value={longitud}
                  onChangeText={setLongitud}
                  keyboardType="numbers-and-punctuation"
                />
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
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Check-out (24h)</Text>
                <TextInput
                  style={styles.input}
                  value={horaCheckout}
                  onChangeText={setHoraCheckout}
                  placeholder="11:00"
                />
              </View>
            </View>

            <Pressable
              disabled={submitting}
              onPress={() => void handleStep1Submit()}
              style={[styles.primaryBtn, submitting && { opacity: 0.6 }]}
            >
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryBtnText}>Guardar y Continuar al Paso 2 →</Text>
              )}
            </Pressable>
          </View>
        ) : null}

        {/* ================= PASO 2: FOTOS, FACILIDADES Y REGLAS ================= */}
        {step === 2 ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>
              Paso 2 · Fotos, Facilidades Eco y Reglas (#{createdAlojamientoId})
            </Text>

            <Text style={styles.label}>Agregar fotografía por URL (HTTPS) *</Text>
            <View style={styles.rowFlex}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                value={fotoUrlInput}
                onChangeText={setFotoUrlInput}
                autoCapitalize="none"
                placeholder="https://images.unsplash.com/..."
                placeholderTextColor={colors.textMuted}
              />
              <Pressable
                style={styles.inlineAddBtn}
                onPress={() => agregarFotoUrl(fotoUrlInput)}
              >
                <Text style={styles.inlineAddText}>+ Añadir</Text>
              </Pressable>
            </View>

            <Text style={styles.hintLabel}>O usa una imagen rápida de muestra:</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8, marginTop: 6 }}
            >
              {FOTOS_SUGERIDAS.map((url, idx) => (
                <Pressable
                  key={url}
                  onPress={() => agregarFotoUrl(url)}
                  style={styles.sampleThumbWrap}
                >
                  <Image source={{ uri: url }} style={styles.sampleThumb} />
                  <Text style={styles.sampleThumbText}>+ Muestra {idx + 1}</Text>
                </Pressable>
              ))}
            </ScrollView>

            {fotosUrls.length > 0 ? (
              <View style={{ marginTop: 10, gap: 8 }}>
                {fotosUrls.map((url, i) => (
                  <View key={url} style={styles.photoItem}>
                    <Image source={{ uri: url }} style={styles.photoPreview} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.photoBadge}>
                        {i === 0 ? '★ Portada Principal' : `Foto #${i + 1}`}
                      </Text>
                      <Text style={styles.muted} numberOfLines={1}>
                        {url}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() =>
                        setFotosUrls((prev) => prev.filter((item) => item !== url))
                      }
                    >
                      <Text style={{ color: colors.danger, fontWeight: '700', fontSize: 12 }}>
                        Quitar
                      </Text>
                    </Pressable>
                  </View>
                ))}
              </View>
            ) : null}

            <Text style={[styles.label, { marginTop: 14 }]}>
              Facilidades Sostenibles ({selectedFacilidades.length} seleccionadas)
            </Text>
            <View style={styles.chipsWrap}>
              {facilidades.map((f) => {
                const active = selectedFacilidades.includes(Number(f.facilidad_id));
                return (
                  <Pressable
                    key={f.facilidad_id}
                    onPress={() => toggleFacilidad(Number(f.facilidad_id))}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {active ? '✓ ' : ''}
                      {f.nombre}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={[styles.label, { marginTop: 14 }]}>
              Reglas de Convivencia ({selectedReglas.length} seleccionadas)
            </Text>
            <View style={styles.chipsWrap}>
              {reglas.map((r) => {
                const active = selectedReglas.includes(Number(r.regla_id));
                return (
                  <Pressable
                    key={r.regla_id}
                    onPress={() => toggleRegla(Number(r.regla_id))}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {active ? '✓ ' : ''}
                      {r.codigo}: {r.descripcion}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Pressable
              disabled={submitting}
              onPress={() => void handleStep2Submit()}
              style={[styles.primaryBtn, submitting && { opacity: 0.6 }]}
            >
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryBtnText}>Guardar y Continuar al Paso 3 →</Text>
              )}
            </Pressable>
          </View>
        ) : null}

        {/* ================= PASO 3: HABITACIONES Y STOCK ================= */}
        {step === 3 ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>
              Paso 3 · Habitaciones y Stock (#{createdAlojamientoId})
            </Text>
            <Text style={styles.muted}>
              Registra uno o varios tipos de habitación con su tarifa y camas.
            </Text>

            <Text style={styles.label}>Nombre del tipo de habitación *</Text>
            <TextInput
              style={styles.input}
              value={nombreProducto}
              onChangeText={setNombreProducto}
              placeholder="Ej. Suite Dosel con Balcón"
              maxLength={120}
              placeholderTextColor={colors.textMuted}
            />

            <View style={[styles.rowFlex, isNarrow && styles.colFlex]}>
              <View style={{ flex: 2 }}>
                <Text style={styles.label}>Plan Alimenticio *</Text>
                <Pressable
                  style={styles.selectBox}
                  onPress={() => setActivePicker('plan')}
                >
                  <Text style={styles.selectText} numberOfLines={1}>
                    {selectedPlan ? selectedPlan.nombre : 'Solo Alojamiento'}
                  </Text>
                  <Text style={styles.chevron}>▾</Text>
                </Pressable>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Stock Habitaciones *</Text>
                <TextInput
                  style={styles.input}
                  value={stockTotalHab}
                  onChangeText={setStockTotalHab}
                  keyboardType="number-pad"
                />
              </View>
            </View>

            <View style={styles.rowFlex}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Adultos *</Text>
                <TextInput
                  style={styles.input}
                  value={capAdultosHab}
                  onChangeText={setCapAdultosHab}
                  keyboardType="number-pad"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Niños</Text>
                <TextInput
                  style={styles.input}
                  value={capNinosHab}
                  onChangeText={setCapNinosHab}
                  keyboardType="number-pad"
                />
              </View>
              <View style={{ flex: 1.3 }}>
                <Text style={styles.label}>USD / noche *</Text>
                <TextInput
                  style={styles.input}
                  value={precioHabUsd}
                  onChangeText={setPrecioHabUsd}
                  keyboardType="decimal-pad"
                />
              </View>
            </View>

            <Text style={styles.label}>Configuración de Camas *</Text>
            <Pressable style={styles.selectBox} onPress={() => setActivePicker('cama')}>
              <Text style={styles.selectText} numberOfLines={1}>
                {camaPreset}
              </Text>
              <Text style={styles.chevron}>▾</Text>
            </Pressable>

            {camaPreset === 'OTRA' ? (
              <TextInput
                style={[styles.input, { marginTop: 8 }]}
                value={camaPersonalizada}
                onChangeText={setCamaPersonalizada}
                placeholder="Ej. 1 Cama King + 1 Cuna"
                placeholderTextColor={colors.textMuted}
              />
            ) : null}

            <View style={[styles.rowFlex, isNarrow && styles.colFlex, { marginTop: 14 }]}>
              <Pressable
                disabled={submitting}
                onPress={() => void handleAddRoomOnly()}
                style={[styles.secondaryBtn, { flex: 1 }]}
              >
                <Text style={styles.secondaryBtnText}>+ Agregar Habitación</Text>
              </Pressable>
              <Pressable
                disabled={submitting}
                onPress={() => void handleStep3Continue()}
                style={[styles.primaryBtn, { flex: 1, marginTop: 0 }]}
              >
                <Text style={styles.primaryBtnText}>Continuar al Paso 4 →</Text>
              </Pressable>
            </View>

            {addedProducts.length > 0 ? (
              <View style={styles.summaryBox}>
                <Text style={styles.summaryTitle}>
                  Habitaciones agregadas ({addedProducts.length}):
                </Text>
                {addedProducts.map((p) => (
                  <Text key={p.codigo} style={styles.muted}>
                    • {p.nombre} ({p.stock} uds · US$ {p.precio.toFixed(2)} · {p.camas})
                  </Text>
                ))}
              </View>
            ) : null}
          </View>
        ) : null}

        {/* ================= PASO 4: POLÍTICAS 5FN Y CUENTAS BANCARIAS ================= */}
        {step === 4 ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>
              Paso 4 · Políticas 5FN y Cuentas Bancarias (#{createdAlojamientoId})
            </Text>

            <Text style={styles.label}>Canal de Distribución Comercial</Text>
            <Pressable style={styles.selectBox} onPress={() => setActivePicker('canal')}>
              <Text style={styles.selectText} numberOfLines={1}>
                {CANALES_5FN.find((c) => c.id === canalId)?.label}
              </Text>
              <Text style={styles.chevron}>▾</Text>
            </Pressable>

            <Text style={styles.label}>Política de Cancelación</Text>
            <Pressable style={styles.selectBox} onPress={() => setActivePicker('politica')}>
              <Text style={styles.selectText} numberOfLines={1}>
                {POLITICAS_5FN.find((p) => p.id === politicaId)?.label}
              </Text>
              <Text style={styles.chevron}>▾</Text>
            </Pressable>

            <View style={styles.bankSection}>
              <Text style={styles.sectionSmall}>
                Cuenta Bancaria Ecuador ({cuentasCount} registrada/s)
              </Text>
              <Text style={styles.muted}>
                Opcional si solo aceptas tarjetas; requerido si deseas recibir transferencias directas.
              </Text>

              <View style={[styles.rowFlex, isNarrow && styles.colFlex]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Banco</Text>
                  <Pressable style={styles.selectBox} onPress={() => setActivePicker('banco')}>
                    <Text style={styles.selectText} numberOfLines={1}>
                      {BANCOS_ECUADOR.find((b) => b.code === banco)?.label}
                    </Text>
                    <Text style={styles.chevron}>▾</Text>
                  </Pressable>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Tipo de cuenta</Text>
                  <Pressable
                    style={styles.selectBox}
                    onPress={() => setActivePicker('tipoCuenta')}
                  >
                    <Text style={styles.selectText}>{tipoCuenta}</Text>
                    <Text style={styles.chevron}>▾</Text>
                  </Pressable>
                </View>
              </View>

              <Text style={styles.label}>Número de cuenta</Text>
              <TextInput
                style={styles.input}
                value={numeroCuenta}
                onChangeText={setNumeroCuenta}
                keyboardType="number-pad"
                placeholder="Ej. 2204567890"
                placeholderTextColor={colors.textMuted}
              />

              <Text style={styles.label}>Nombre completo del titular</Text>
              <TextInput
                style={styles.input}
                value={nombreTitular}
                onChangeText={setNombreTitular}
                placeholder="Ej. Mateo Villalobos"
                placeholderTextColor={colors.textMuted}
              />

              <Text style={styles.label}>Cédula o RUC del titular (10–13 dígitos)</Text>
              <TextInput
                style={styles.input}
                value={identificacionTitular}
                onChangeText={setIdentificacionTitular}
                keyboardType="number-pad"
                placeholder="Ej. 1712345678001"
                placeholderTextColor={colors.textMuted}
              />

              <Pressable
                disabled={submitting}
                onPress={async () => {
                  const ok = await handleAgregarCuentaBancaria();
                  if (ok) Alert.alert('Cuenta guardada', 'Cuenta bancaria vinculada.');
                }}
                style={[styles.secondaryBtn, { marginTop: 10 }]}
              >
                <Text style={styles.secondaryBtnText}>+ Guardar Esta Cuenta Bancaria</Text>
              </Pressable>
            </View>

            <Pressable
              disabled={submitting}
              onPress={() => void handleStep4Finish()}
              style={[styles.primaryBtn, submitting && { opacity: 0.6 }]}
            >
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryBtnText}>Finalizar y Publicar Alojamiento ✓</Text>
              )}
            </Pressable>
          </View>
        ) : null}
      </ScrollView>

      {/* MODAL REUTILIZABLE PARA SELECTORES NATIVOS RESPONSIVOS */}
      <Modal
        visible={activePicker !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setActivePicker(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.sectionSmall}>Selecciona una opción</Text>
              <Pressable onPress={() => setActivePicker(null)}>
                <Text style={{ color: colors.primary, fontWeight: '800' }}>Cerrar</Text>
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 360 }}>
              {activePicker === 'tipo' &&
                tipos.map((t) => (
                  <Pressable
                    key={t.tipo_id}
                    style={styles.pickerRow}
                    onPress={() => {
                      setTipoId(Number(t.tipo_id));
                      setActivePicker(null);
                    }}
                  >
                    <Text style={styles.pickerText}>
                      {t.nombre} ({t.codigo})
                    </Text>
                  </Pressable>
                ))}

              {activePicker === 'ciudad' &&
                ciudades.map((c) => (
                  <Pressable
                    key={c.ciudad_id}
                    style={styles.pickerRow}
                    onPress={() => {
                      setCiudadId(Number(c.ciudad_id));
                      if (c.latitud != null) setLatitud(String(c.latitud));
                      if (c.longitud != null) setLongitud(String(c.longitud));
                      setIsMapVerified(false);
                      setActivePicker(null);
                    }}
                  >
                    <Text style={styles.pickerText}>
                      {c.nombre}
                      {c.provincia ? ` (${c.provincia})` : ''}
                    </Text>
                  </Pressable>
                ))}

              {activePicker === 'plan' &&
                planes.map((p) => (
                  <Pressable
                    key={p.plan_id}
                    style={styles.pickerRow}
                    onPress={() => {
                      setPlanId(Number(p.plan_id));
                      setActivePicker(null);
                    }}
                  >
                    <Text style={styles.pickerText}>{p.nombre}</Text>
                  </Pressable>
                ))}

              {activePicker === 'cama' &&
                CAMAS_PRESETS.map((preset) => (
                  <Pressable
                    key={preset}
                    style={styles.pickerRow}
                    onPress={() => {
                      setCamaPreset(preset);
                      setActivePicker(null);
                    }}
                  >
                    <Text style={styles.pickerText}>{preset}</Text>
                  </Pressable>
                ))}

              {activePicker === 'canal' &&
                CANALES_5FN.map((c) => (
                  <Pressable
                    key={c.id}
                    style={styles.pickerRow}
                    onPress={() => {
                      setCanalId(c.id);
                      setActivePicker(null);
                    }}
                  >
                    <Text style={styles.pickerText}>{c.label}</Text>
                  </Pressable>
                ))}

              {activePicker === 'politica' &&
                POLITICAS_5FN.map((p) => (
                  <Pressable
                    key={p.id}
                    style={styles.pickerRow}
                    onPress={() => {
                      setPoliticaId(p.id);
                      setActivePicker(null);
                    }}
                  >
                    <Text style={styles.pickerText}>{p.label}</Text>
                  </Pressable>
                ))}

              {activePicker === 'banco' &&
                BANCOS_ECUADOR.map((b) => (
                  <Pressable
                    key={b.code}
                    style={styles.pickerRow}
                    onPress={() => {
                      setBanco(b.code);
                      setActivePicker(null);
                    }}
                  >
                    <Text style={styles.pickerText}>{b.label}</Text>
                  </Pressable>
                ))}

              {activePicker === 'tipoCuenta' &&
                (['AHORROS', 'CORRIENTE'] as const).map((tc) => (
                  <Pressable
                    key={tc}
                    style={styles.pickerRow}
                    onPress={() => {
                      setTipoCuenta(tc);
                      setActivePicker(null);
                    }}
                  >
                    <Text style={styles.pickerText}>{tc}</Text>
                  </Pressable>
                ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    center: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: colors.background,
      padding: 24,
    },
    stepperWrap: {
      flexDirection: 'row',
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 10,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderColor: colors.border,
    },
    stepPill: {
      flex: 1,
      paddingVertical: 6,
      paddingHorizontal: 4,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
    },
    stepPillActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    stepPillDone: {
      backgroundColor: colors.success,
      borderColor: colors.success,
    },
    stepPillText: { fontSize: 11, fontWeight: '700', color: colors.textMuted },
    scrollContainer: { padding: 14, paddingBottom: 34 },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 14,
      padding: 16,
      borderWidth: 1,
      borderColor: colors.border,
    },
    sectionTitle: { fontSize: 17, fontWeight: '800', color: colors.text },
    sectionSmall: { fontSize: 14, fontWeight: '800', color: colors.text },
    muted: { fontSize: 12, color: colors.textMuted, marginTop: 4 },
    label: { fontSize: 12, fontWeight: '700', color: colors.text, marginTop: 12, marginBottom: 4 },
    hintLabel: { fontSize: 11, color: colors.textMuted, marginTop: 10 },
    rowFlex: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
    colFlex: { flexDirection: 'column', gap: 0, alignItems: 'stretch' },
    input: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 9,
      paddingHorizontal: 11,
      paddingVertical: 9,
      fontSize: 14,
      color: colors.text,
      backgroundColor: colors.background,
    },
    selectBox: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 9,
      paddingHorizontal: 11,
      paddingVertical: 10,
      backgroundColor: colors.background,
      gap: 6,
    },
    selectText: { flex: 1, fontSize: 14, color: colors.text, fontWeight: '600' },
    chevron: { fontSize: 13, color: colors.textMuted },
    inlineAddBtn: {
      backgroundColor: colors.primary,
      paddingHorizontal: 14,
      paddingVertical: 11,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
    },
    inlineAddText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
    sampleThumbWrap: { alignItems: 'center', width: 92 },
    sampleThumb: { width: 92, height: 60, borderRadius: 8, backgroundColor: colors.surfaceMuted },
    sampleThumbText: { fontSize: 11, fontWeight: '700', color: colors.primary, marginTop: 3 },
    photoItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      padding: 8,
      borderRadius: 9,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
    },
    photoPreview: { width: 48, height: 48, borderRadius: 6 },
    photoBadge: { fontSize: 12, fontWeight: '700', color: colors.primary },
    chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
    chip: {
      paddingHorizontal: 10,
      paddingVertical: 7,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
    },
    chipActive: { backgroundColor: colors.successBg, borderColor: colors.success },
    chipText: { fontSize: 12, color: colors.text },
    chipTextActive: { color: colors.success, fontWeight: '700' },
    primaryBtn: {
      marginTop: 18,
      backgroundColor: colors.primary,
      paddingVertical: 13,
      paddingHorizontal: 16,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
    },
    primaryBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
    secondaryBtn: {
      backgroundColor: colors.surfaceMuted,
      paddingVertical: 12,
      paddingHorizontal: 14,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    secondaryBtnText: { color: colors.text, fontWeight: '700', fontSize: 13 },
    summaryBox: {
      marginTop: 14,
      padding: 12,
      borderRadius: 10,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
    },
    summaryTitle: { fontSize: 13, fontWeight: '800', color: colors.text, marginBottom: 4 },
    bankSection: {
      marginTop: 14,
      padding: 12,
      borderRadius: 10,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
    },
    modalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.55)',
      justifyContent: 'flex-end',
    },
    modalSheet: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: 18,
      borderTopRightRadius: 18,
      padding: 16,
      borderTopWidth: 1,
      borderColor: colors.border,
    },
    modalHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingBottom: 10,
      borderBottomWidth: 1,
      borderColor: colors.border,
      marginBottom: 6,
    },
    pickerRow: {
      paddingVertical: 12,
      borderBottomWidth: 1,
      borderColor: colors.border,
    },
    pickerText: { fontSize: 15, color: colors.text },
  });
