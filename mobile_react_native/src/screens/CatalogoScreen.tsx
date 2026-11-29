import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Button,
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { COLORS } from '../config';
import { getCatalogo, mensajeDeError } from '../api/client';
import type { ServicioItem } from '../types';
import type { RootStackParamList } from '../navigation/AppNavigator';

type Props = NativeStackScreenProps<RootStackParamList, 'Catalogo'>;

export default function CatalogoScreen({ navigation }: Props) {
  const [items, setItems] = useState<ServicioItem[]>([]);
  const [cargando, setCargando] = useState(true);
  const [refrescando, setRefrescando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState('');
  const enCurso = useRef(false);

  const cargar = useCallback(async (silencioso = false) => {
    if (enCurso.current) return; // no solapar peticiones
    enCurso.current = true;
    try {
      const datos = await getCatalogo();
      setItems(datos);
      setError(null);
    } catch (e) {
      // En el sondeo se conserva lo último real; en carga explícita se informa.
      if (!silencioso) {
        setError(mensajeDeError(e));
      }
    } finally {
      enCurso.current = false;
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
    const id = setInterval(() => {
      void cargar(true);
    }, 12_000); // sincronización en vivo con Azure
    return () => clearInterval(id);
  }, [cargar]);

  const onRefresh = useCallback(async () => {
    setRefrescando(true);
    try {
      await cargar();
    } finally {
      setRefrescando(false);
    }
  }, [cargar]);

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (it) =>
        it.nombre.toLowerCase().includes(q) ||
        (it.ciudad ?? '').toLowerCase().includes(q) ||
        (it.tipoNombre ?? '').toLowerCase().includes(q),
    );
  }, [items, busqueda]);

  if (cargando && items.length === 0) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.loadingText}>Cargando alojamientos sostenibles...</Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.background }}>
      <View style={styles.searchWrap}>
        <TextInput
          style={styles.searchInput}
          value={busqueda}
          onChangeText={setBusqueda}
          placeholder="Buscar por nombre, ciudad o eco-lodge..."
          placeholderTextColor={COLORS.textMuted}
          clearButtonMode="while-editing"
        />
      </View>

      <FlatList
        data={filtrados}
        keyExtractor={(item, i) => item.id || String(i)}
        contentContainerStyle={
          filtrados.length === 0 ? { flexGrow: 1, padding: 16 } : { padding: 14, gap: 12 }
        }
        refreshControl={
          <RefreshControl
            refreshing={refrescando}
            onRefresh={onRefresh}
            colors={[COLORS.primary]}
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>
              {error ??
                (busqueda.trim()
                  ? 'No hay alojamientos que coincidan con tu búsqueda.'
                  : 'No hay servicios disponibles en este momento.')}
            </Text>
            <Button title="Reintentar" color={COLORS.primary} onPress={() => void cargar()} />
          </View>
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => navigation.navigate('Detalle', { servicio: item })}
            style={styles.card}
          >
            {item.imagenUrl ? (
              <Image source={{ uri: item.imagenUrl }} style={styles.image} />
            ) : (
              <View style={[styles.image, styles.imagePlaceholder]}>
                <Text style={styles.placeholderText}>Sin foto</Text>
              </View>
            )}
            <View style={styles.cardBody}>
              <View style={styles.rowBetween}>
                <Text style={styles.badgeText}>{item.tipoNombre ?? 'Alojamiento'}</Text>
                {item.calificacionPromedio !== null ? (
                  <Text style={styles.rating}>★ {item.calificacionPromedio.toFixed(1)}</Text>
                ) : null}
              </View>
              <Text style={styles.title} numberOfLines={2}>
                {item.nombre}
              </Text>
              {item.ciudad ? <Text style={styles.city}>{item.ciudad}</Text> : null}
              <View style={[styles.rowBetween, { marginTop: 8 }]}>
                <Text style={styles.price}>
                  {item.precio !== null
                    ? `US$ ${item.precio.toFixed(2)} / noche`
                    : 'Precio no disponible'}
                </Text>
                {item.cuposDisponibles !== null ? (
                  <Text style={styles.stock}>{item.cuposDisponibles} hab.</Text>
                ) : null}
              </View>
            </View>
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.background,
    padding: 24,
  },
  loadingText: { marginTop: 10, color: COLORS.textMuted, fontSize: 14 },
  searchWrap: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 6,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  searchInput: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: COLORS.text,
    fontSize: 14,
  },
  emptyBox: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  emptyText: {
    textAlign: 'center',
    marginBottom: 14,
    color: COLORS.textMuted,
    fontSize: 15,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  image: { width: '100%', height: 170, backgroundColor: COLORS.surfaceMuted },
  imagePlaceholder: { alignItems: 'center', justifyContent: 'center' },
  placeholderText: { color: COLORS.textMuted, fontSize: 13 },
  cardBody: { padding: 14 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.secondary,
    textTransform: 'uppercase',
  },
  rating: { fontSize: 13, fontWeight: '700', color: COLORS.primary },
  title: { fontSize: 17, fontWeight: '800', color: COLORS.text, marginTop: 4 },
  city: { fontSize: 13, color: COLORS.textMuted, marginTop: 2 },
  price: { fontSize: 16, fontWeight: '800', color: COLORS.primary },
  stock: { fontSize: 12, color: COLORS.secondary, fontWeight: '600' },
});
