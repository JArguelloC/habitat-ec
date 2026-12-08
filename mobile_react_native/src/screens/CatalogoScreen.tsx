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
import type { AppColors } from '../config';
import { getCatalogo, mensajeDeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import type { ServicioItem } from '../types';
import type { RootStackParamList } from '../navigation/AppNavigator';

type Props = NativeStackScreenProps<RootStackParamList, 'Catalogo'>;

export default function CatalogoScreen({ navigation }: Props) {
  const { usuario, cerrarSesion } = useAuth();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const roles = usuario?.roles ?? [];
  const isSuperadmin = roles.includes('SUPERADMIN');
  const isAdmin = isSuperadmin || roles.includes('ADMIN');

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
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>Cargando alojamientos sostenibles...</Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {usuario ? (
        <View style={styles.roleBar}>
          <Text style={styles.roleInfo} numberOfLines={1}>
            {usuario.nombre} · {isSuperadmin ? 'SUPERADMIN' : isAdmin ? 'ANFITRIÓN' : 'VIAJERO'}
          </Text>
          <View style={styles.roleActions}>
            {isSuperadmin ? (
              <Pressable
                style={styles.rolePill}
                onPress={() => navigation.navigate('SuperadminDashboard')}
              >
                <Text style={styles.rolePillText}>Panel Superadmin</Text>
              </Pressable>
            ) : null}
            {isAdmin ? (
              <Pressable
                style={styles.rolePill}
                onPress={() => navigation.navigate('AdminDashboard')}
              >
                <Text style={styles.rolePillText}>Panel Anfitrión</Text>
              </Pressable>
            ) : null}
            <Pressable onPress={() => void cerrarSesion()}>
              <Text style={styles.logoutText}>Salir</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      <View style={styles.searchWrap}>
        <TextInput
          style={styles.searchInput}
          value={busqueda}
          onChangeText={setBusqueda}
          placeholder="Buscar por nombre, ciudad o eco-lodge..."
          placeholderTextColor={colors.textMuted}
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
            colors={[colors.primary]}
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
            <Button title="Reintentar" color={colors.primary} onPress={() => void cargar()} />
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

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    center: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.background,
      padding: 24,
    },
    loadingText: { marginTop: 10, color: colors.textMuted, fontSize: 14 },
    roleBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.surface,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderBottomWidth: 1,
      borderColor: colors.border,
      gap: 8,
    },
    roleInfo: { flex: 1, fontSize: 12, fontWeight: '700', color: colors.textMuted },
    roleActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    rolePill: {
      backgroundColor: colors.surfaceMuted,
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: colors.border,
    },
    rolePillText: { fontSize: 11, fontWeight: '700', color: colors.primary },
    logoutText: { fontSize: 12, fontWeight: '700', color: colors.danger },
    searchWrap: {
      paddingHorizontal: 14,
      paddingTop: 10,
      paddingBottom: 6,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    searchInput: {
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 9,
      color: colors.text,
      fontSize: 14,
    },
    emptyBox: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
    emptyText: {
      textAlign: 'center',
      marginBottom: 14,
      color: colors.textMuted,
      fontSize: 15,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 14,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: colors.border,
    },
    image: { width: '100%', height: 170, backgroundColor: colors.surfaceMuted },
    imagePlaceholder: { alignItems: 'center', justifyContent: 'center' },
    placeholderText: { color: colors.textMuted, fontSize: 13 },
    cardBody: { padding: 14 },
    rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    badgeText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.secondary,
      textTransform: 'uppercase',
    },
    rating: { fontSize: 13, fontWeight: '700', color: colors.primary },
    title: { fontSize: 17, fontWeight: '800', color: colors.text, marginTop: 4 },
    city: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
    price: { fontSize: 16, fontWeight: '800', color: colors.primary },
    stock: { fontSize: 12, color: colors.secondary, fontWeight: '600' },
  });
