import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { AppColors } from '../config';
import {
  crearAdminSuperadmin,
  despacharOutboxSuperadmin,
  getAuditoriaForenseSuperadmin,
  getOutboxSuperadmin,
  getUsuariosSuperadmin,
  getWebhooksSuperadmin,
  mensajeDeError,
  toggleEstadoUsuarioSuperadmin,
} from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import type {
  AuditoriaForenseItem,
  GlobalUserItem,
  OutboxEventItem,
  WebhookSubItem,
} from '../types';
import type { RootStackParamList } from '../navigation/AppNavigator';

type Props = NativeStackScreenProps<RootStackParamList, 'SuperadminDashboard'>;
type SuperTab = 'outbox' | 'usuarios' | 'auditoria';

export default function SuperadminDashboardScreen({ navigation }: Props) {
  const { usuario, cerrarSesion } = useAuth();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [tab, setTab] = useState<SuperTab>('outbox');
  const [cargando, setCargando] = useState(true);
  const [refrescando, setRefrescando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [outbox, setOutbox] = useState<OutboxEventItem[]>([]);
  const [webhooks, setWebhooks] = useState<WebhookSubItem[]>([]);
  const [usuarios, setUsuarios] = useState<GlobalUserItem[]>([]);
  const [auditoria, setAuditoria] = useState<AuditoriaForenseItem[]>([]);
  const [despachando, setDespachando] = useState(false);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  // Form rápido crear cuenta ADMIN (Anfitrión)
  const [mostrarFormAdmin, setMostrarFormAdmin] = useState(false);
  const [admNombre, setAdmNombre] = useState('');
  const [admApellido, setAdmApellido] = useState('');
  const [admCorreo, setAdmCorreo] = useState('');
  const [admPassword, setAdmPassword] = useState('');
  const [mostrarAdmPass, setMostrarAdmPass] = useState(false);
  const [creandoAdmin, setCreandoAdmin] = useState(false);

  const cargar = useCallback(async () => {
    setError(null);
    try {
      const [outRes, whRes, usrRes, audRes] = await Promise.all([
        getOutboxSuperadmin(undefined, 30),
        getWebhooksSuperadmin(),
        getUsuariosSuperadmin(),
        getAuditoriaForenseSuperadmin(25),
      ]);
      setOutbox(outRes);
      setWebhooks(whRes);
      setUsuarios(usrRes);
      setAuditoria(audRes);
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setCargando(false);
      setRefrescando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const onRefresh = useCallback(() => {
    setRefrescando(true);
    void cargar();
  }, [cargar]);

  async function handleDespacharOutbox() {
    if (despachando) return;
    setDespachando(true);
    try {
      const res = await despacharOutboxSuperadmin();
      Alert.alert(
        'Transactional Outbox',
        `${res.mensaje} (Procesados: ${res.eventosProcesados})`,
      );
      await cargar();
    } catch (e) {
      Alert.alert('Error al despachar', mensajeDeError(e));
    } finally {
      setDespachando(false);
    }
  }

  async function handleToggleUsuario(u: GlobalUserItem) {
    setBusyUserId(u.usuario_id);
    try {
      const res = await toggleEstadoUsuarioSuperadmin(u.usuario_id, !u.activo);
      Alert.alert('Estado actualizado', res.mensaje);
      await cargar();
    } catch (e) {
      Alert.alert('Error', mensajeDeError(e));
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleCrearAdmin() {
    if (creandoAdmin) return;
    if (!admNombre.trim() || !admApellido.trim() || !admCorreo.includes('@') || admPassword.length < 8) {
      Alert.alert(
        'Validación',
        'Completa nombre, apellido, correo válido y contraseña mínima de 8 caracteres.',
      );
      return;
    }
    setCreandoAdmin(true);
    try {
      await crearAdminSuperadmin({
        nombre: admNombre.trim(),
        apellido: admApellido.trim(),
        correo: admCorreo.trim().toLowerCase(),
        password: admPassword,
      });
      Alert.alert('Anfitrión creado', `Cuenta ADMIN creada para ${admCorreo.trim()}`);
      setAdmNombre('');
      setAdmApellido('');
      setAdmCorreo('');
      setAdmPassword('');
      setMostrarFormAdmin(false);
      await cargar();
    } catch (e) {
      Alert.alert('No se pudo crear ADMIN', mensajeDeError(e));
    } finally {
      setCreandoAdmin(false);
    }
  }

  const pendientesCount = outbox.filter((o) => o.estado_despacho === 'PENDIENTE').length;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* Header RBAC Superadmin */}
      <View style={styles.topBar}>
        <View style={{ flex: 1 }}>
          <Text style={styles.roleTag}>SUPERANFITRIÓN · GOBIERNO GLOBAL (RBAC SUPERADMIN)</Text>
          <Text style={styles.userSub} numberOfLines={1}>
            {usuario?.nombre} {usuario?.apellido} · {usuario?.correo}
          </Text>
        </View>
        <View style={styles.topActions}>
          <Pressable
            style={styles.pillBtn}
            onPress={() => navigation.navigate('AdminDashboard')}
          >
            <Text style={styles.pillBtnText}>Anfitrión</Text>
          </Pressable>
          <Pressable style={styles.pillBtn} onPress={() => navigation.navigate('Catalogo')}>
            <Text style={styles.pillBtnText}>Catálogo</Text>
          </Pressable>
          <Pressable style={styles.logoutBtn} onPress={() => void cerrarSesion()}>
            <Text style={styles.logoutText}>Salir</Text>
          </Pressable>
        </View>
      </View>

      {/* Tabs */}
      <View style={styles.tabRow}>
        {(
          [
            ['outbox', `Outbox/B2B (${pendientesCount})`],
            ['usuarios', `Usuarios (${usuarios.length})`],
            ['auditoria', `Forense (${auditoria.length})`],
          ] as Array<[SuperTab, string]>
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
          <Text style={styles.muted}>Cargando consola maestra de Superadmin...</Text>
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

          {tab === 'outbox' ? (
            <>
              <View style={styles.card}>
                <Text style={styles.cardTitle}>
                  Sincronización Outbox & Booking Central (HMAC-SHA256)
                </Text>
                <Text style={styles.muted}>
                  Eventos recientes: {outbox.length} · Pendientes: {pendientesCount} · Webhooks
                  activos: {webhooks.filter((w) => w.activo).length}
                </Text>
                <Pressable
                  disabled={despachando}
                  onPress={() => void handleDespacharOutbox()}
                  style={[styles.primaryBtn, { marginTop: 10, alignSelf: 'flex-start' }]}
                >
                  <Text style={styles.primaryBtnText}>
                    {despachando
                      ? 'Despachando...'
                      : 'Despachar Outbox Pendiente (HMAC-SHA256)'}
                  </Text>
                </Pressable>
              </View>

              {webhooks.length > 0 ? (
                <View style={styles.card}>
                  <Text style={styles.sectionSmall}>Webhooks B2B Suscritos</Text>
                  {webhooks.map((w) => (
                    <Text key={w.id} style={styles.muted}>
                      • {w.url} ({w.activo ? 'ACTIVO' : 'INACTIVO'})
                    </Text>
                  ))}
                </View>
              ) : null}

              {outbox.map((ev) => (
                <View key={String(ev.event_id)} style={styles.card}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.locator}>{ev.event_type}</Text>
                    <View
                      style={[
                        styles.statusPill,
                        ev.estado_despacho === 'PENDIENTE'
                          ? { backgroundColor: colors.warningBg }
                          : { backgroundColor: colors.successBg },
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusText,
                          ev.estado_despacho === 'PENDIENTE'
                            ? { color: colors.warning }
                            : { color: colors.success },
                        ]}
                      >
                        {ev.estado_despacho}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.muted}>
                    Recurso: {ev.resource_id} · Origen: {ev.protocolo_origen} · Intentos:{' '}
                    {ev.intentos}
                  </Text>
                  <Text style={styles.mono}>Correlation: {ev.correlation_id}</Text>
                </View>
              ))}
            </>
          ) : null}

          {tab === 'usuarios' ? (
            <>
              <View style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>Control RBAC de Usuarios</Text>
                  <Pressable
                    style={styles.pillBtn}
                    onPress={() => setMostrarFormAdmin((v) => !v)}
                  >
                    <Text style={styles.pillBtnText}>
                      {mostrarFormAdmin ? 'Cerrar' : '+ Nuevo ADMIN'}
                    </Text>
                  </Pressable>
                </View>

                {mostrarFormAdmin ? (
                  <View style={{ marginTop: 10 }}>
                    <Text style={styles.label}>Nombre</Text>
                    <TextInput
                      style={styles.input}
                      value={admNombre}
                      onChangeText={setAdmNombre}
                      placeholder="Ej. Carlos"
                    />
                    <Text style={styles.label}>Apellido</Text>
                    <TextInput
                      style={styles.input}
                      value={admApellido}
                      onChangeText={setAdmApellido}
                      placeholder="Ej. Mendoza"
                    />
                    <Text style={styles.label}>Correo</Text>
                    <TextInput
                      style={styles.input}
                      value={admCorreo}
                      onChangeText={setAdmCorreo}
                      autoCapitalize="none"
                      keyboardType="email-address"
                      placeholder="anfitrion@habitat.ec"
                    />
                    <Text style={styles.label}>Contraseña inicial (mín. 8)</Text>
                    <View style={styles.passwordRow}>
                      <TextInput
                        style={styles.passwordField}
                        value={admPassword}
                        onChangeText={setAdmPassword}
                        secureTextEntry={!mostrarAdmPass}
                        autoCapitalize="none"
                      />
                      <Pressable
                        hitSlop={8}
                        onPress={() => setMostrarAdmPass((v) => !v)}
                        style={styles.eyeToggle}
                      >
                        <Text style={styles.eyeToggleText}>
                          {mostrarAdmPass ? 'Ocultar' : 'Ver'}
                        </Text>
                      </Pressable>
                    </View>
                    <Pressable
                      disabled={creandoAdmin}
                      style={[styles.primaryBtn, { marginTop: 10, alignSelf: 'flex-start' }]}
                      onPress={() => void handleCrearAdmin()}
                    >
                      <Text style={styles.primaryBtnText}>
                        {creandoAdmin ? 'Creando...' : 'Crear Cuenta ADMIN'}
                      </Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>

              {usuarios.map((u) => {
                const rolesText = (u.roles || []).map((r) => r.codigo).join(', ') || 'CLIENTE';
                return (
                  <View key={u.usuario_id} style={styles.card}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.locator}>{rolesText}</Text>
                      <Text
                        style={[
                          styles.statusText,
                          !u.activo && { color: colors.danger },
                        ]}
                      >
                        {u.activo ? 'ACTIVO' : 'SUSPENDIDO'}
                      </Text>
                    </View>
                    <Text style={styles.cardTitle}>
                      {u.nombre} {u.apellido}
                    </Text>
                    <Text style={styles.muted}>{u.correo}</Text>
                    {u.usuario_id !== usuario?.usuarioId ? (
                      <Pressable
                        disabled={busyUserId === u.usuario_id}
                        onPress={() => void handleToggleUsuario(u)}
                        style={[
                          u.activo ? styles.dangerBtn : styles.secondaryBtn,
                          { marginTop: 8, alignSelf: 'flex-start' },
                        ]}
                      >
                        <Text style={u.activo ? styles.dangerBtnText : styles.secondaryBtnText}>
                          {u.activo ? 'Suspender cuenta' : 'Reactivar cuenta'}
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                );
              })}
            </>
          ) : null}

          {tab === 'auditoria' ? (
            auditoria.map((a) => (
              <View key={String(a.auditoria_id)} style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.locator}>
                    {a.nombre_tabla} · {a.operacion}
                  </Text>
                  <Text style={styles.muted}>#{a.registro_id}</Text>
                </View>
                <Text style={styles.mono}>
                  {String(a.ejecutado_en).slice(0, 19).replace('T', ' ')}
                </Text>
                {a.correlation_id ? (
                  <Text style={styles.mono}>Corr: {a.correlation_id}</Text>
                ) : null}
              </View>
            ))
          ) : null}
        </ScrollView>
      )}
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
    roleTag: { fontSize: 10, fontWeight: '800', color: colors.primary },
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
    tabText: { fontSize: 11, fontWeight: '700', color: colors.textMuted },
    tabTextActive: { color: '#FFFFFF' },
    scrollBody: { padding: 14, gap: 12, paddingBottom: 28 },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 12,
      padding: 14,
      borderWidth: 1,
      borderColor: colors.border,
    },
    rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    locator: { fontSize: 13, fontWeight: '800', color: colors.primary },
    sectionSmall: { fontSize: 13, fontWeight: '800', color: colors.text, marginBottom: 4 },
    statusPill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
    statusText: { fontSize: 11, fontWeight: '800', color: colors.success },
    cardTitle: { fontSize: 15, fontWeight: '800', color: colors.text, marginTop: 2 },
    muted: { fontSize: 12, color: colors.textMuted, marginTop: 3 },
    mono: { fontSize: 11, color: colors.textMuted, marginTop: 3, fontFamily: 'monospace' },
    primaryBtn: {
      backgroundColor: colors.primary,
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderRadius: 8,
    },
    primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
    secondaryBtn: {
      backgroundColor: colors.surfaceMuted,
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.border,
    },
    secondaryBtnText: { color: colors.text, fontWeight: '700', fontSize: 12 },
    dangerBtn: {
      backgroundColor: colors.dangerBg,
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 8,
    },
    dangerBtnText: { color: colors.danger, fontWeight: '700', fontSize: 12 },
    errorBox: { backgroundColor: colors.dangerBg, borderRadius: 10, padding: 12 },
    errorText: { color: colors.danger, fontSize: 13, fontWeight: '600' },
    label: { fontSize: 12, fontWeight: '700', color: colors.textMuted, marginTop: 8 },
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
    passwordRow: {
      flexDirection: 'row',
      alignItems: 'center',
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      marginTop: 4,
      paddingLeft: 10,
      paddingRight: 8,
      backgroundColor: colors.background,
    },
    passwordField: { flex: 1, paddingVertical: 8, fontSize: 14, color: colors.text },
    eyeToggle: { paddingHorizontal: 8, paddingVertical: 6 },
    eyeToggleText: { fontSize: 12, fontWeight: '700', color: colors.primary },
  });
