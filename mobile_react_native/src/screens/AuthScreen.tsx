import React, { useMemo, useState } from 'react';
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
import Svg, { Circle, Path } from 'react-native-svg';
import type { AppColors } from '../config';
import { mensajeDeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import type { RootStackParamList } from '../navigation/AppNavigator';

type Props = NativeStackScreenProps<RootStackParamList, 'Auth'>;

export default function AuthScreen({ navigation }: Props) {
  const { iniciarSesion, registrarse } = useAuth();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [modo, setModo] = useState<'login' | 'register'>('login');
  const [nombre, setNombre] = useState('');
  const [apellido, setApellido] = useState('');
  const [correo, setCorreo] = useState('');
  const [password, setPassword] = useState('');
  const [mostrarPassword, setMostrarPassword] = useState(false);
  const [telefono, setTelefono] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit() {
    if (enviando) return;
    setError(null);

    if (!correo.trim() || !password) {
      setError('Ingresa tu correo y contraseña.');
      return;
    }

    if (modo === 'register') {
      if (nombre.trim().length < 2 || apellido.trim().length < 2) {
        setError('Nombre y apellido deben tener al menos 2 letras (solo letras y espacios).');
        return;
      }
      if (password.length < 8) {
        setError('La contraseña para registro debe tener al menos 8 caracteres.');
        return;
      }
    }

    setEnviando(true);
    try {
      if (modo === 'login') {
        await iniciarSesion(correo, password);
      } else {
        await registrarse({ nombre, apellido, correo, password, telefono });
      }
      if (navigation.canGoBack()) {
        navigation.goBack();
      }
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <Text style={styles.title}>
            {modo === 'login' ? 'Hábitat EC · Iniciar Sesión' : 'Crear Cuenta de Viajero'}
          </Text>
          <Text style={styles.subtitle}>
            {modo === 'login'
              ? 'Ingresa con tus credenciales asignadas (Viajero, Anfitrión o Superanfitrión).'
              : 'Regístrate como Viajero para explorar alojamientos, reservar y generar vouchers QR.'}
          </Text>

          <View style={styles.switchRow}>
            <Pressable
              onPress={() => {
                setModo('login');
                setError(null);
              }}
              style={[styles.switchBtn, modo === 'login' && styles.switchBtnActive]}
            >
              <Text style={[styles.switchText, modo === 'login' && styles.switchTextActive]}>
                Ingresar
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setModo('register');
                setError(null);
              }}
              style={[styles.switchBtn, modo === 'register' && styles.switchBtnActive]}
            >
              <Text style={[styles.switchText, modo === 'register' && styles.switchTextActive]}>
                Registrarse
              </Text>
            </Pressable>
          </View>

          {modo === 'register' ? (
            <>
              <Text style={styles.label}>Nombre</Text>
              <TextInput
                style={styles.input}
                value={nombre}
                onChangeText={setNombre}
                placeholder="Ej. María"
                placeholderTextColor={colors.textMuted}
              />
              <Text style={styles.label}>Apellido</Text>
              <TextInput
                style={styles.input}
                value={apellido}
                onChangeText={setApellido}
                placeholder="Ej. Paredes"
                placeholderTextColor={colors.textMuted}
              />
              <Text style={styles.label}>Teléfono Ecuador (opcional)</Text>
              <TextInput
                style={styles.input}
                value={telefono}
                onChangeText={setTelefono}
                placeholder="Ej. 0981122334"
                keyboardType="phone-pad"
                placeholderTextColor={colors.textMuted}
              />
            </>
          ) : null}

          <Text style={styles.label}>Correo electrónico</Text>
          <TextInput
            style={styles.input}
            value={correo}
            onChangeText={setCorreo}
            placeholder="viajero@ejemplo.com"
            autoCapitalize="none"
            keyboardType="email-address"
            placeholderTextColor={colors.textMuted}
          />

          <Text style={styles.label}>Contraseña</Text>
          <View style={styles.passwordWrap}>
            <TextInput
              style={styles.passwordInput}
              value={password}
              onChangeText={setPassword}
              placeholder={modo === 'register' ? 'Mínimo 8 caracteres' : 'Tu contraseña'}
              secureTextEntry={!mostrarPassword}
              autoCapitalize="none"
              autoCorrect={false}
              placeholderTextColor={colors.textMuted}
            />
            <Pressable
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={
                mostrarPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'
              }
              onPress={() => setMostrarPassword((v) => !v)}
              style={styles.eyeBtn}
            >
              <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
                <Path
                  d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z"
                  stroke={colors.textMuted}
                  strokeWidth={1.9}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {mostrarPassword ? (
                  <>
                    <Circle
                      cx={12}
                      cy={12}
                      r={3}
                      stroke={colors.primary}
                      strokeWidth={1.9}
                    />
                    <Path
                      d="M3 3l18 18"
                      stroke={colors.primary}
                      strokeWidth={1.9}
                      strokeLinecap="round"
                    />
                  </>
                ) : (
                  <Circle
                    cx={12}
                    cy={12}
                    r={3}
                    stroke={colors.textMuted}
                    strokeWidth={1.9}
                  />
                )}
              </Svg>
              <Text style={styles.eyeText}>{mostrarPassword ? 'Ocultar' : 'Ver'}</Text>
            </Pressable>
          </View>

          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <Pressable
            onPress={handleSubmit}
            disabled={enviando}
            style={[styles.submitBtn, enviando && { opacity: 0.7 }]}
          >
            {enviando ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.submitText}>
                {modo === 'login' ? 'Ingresar' : 'Registrarme'}
              </Text>
            )}
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    container: { padding: 16, flexGrow: 1, justifyContent: 'center' },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 14,
      padding: 18,
      borderWidth: 1,
      borderColor: colors.border,
    },
    title: { fontSize: 20, fontWeight: '800', color: colors.text, marginBottom: 4 },
    subtitle: { fontSize: 13, color: colors.textMuted, marginBottom: 14 },
    switchRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
    switchBtn: {
      flex: 1,
      paddingVertical: 9,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      backgroundColor: colors.surfaceMuted,
    },
    switchBtnActive: { backgroundColor: colors.primary, borderColor: colors.primary },
    switchText: { color: colors.text, fontWeight: '600' },
    switchTextActive: { color: '#FFFFFF' },
    label: { fontSize: 13, fontWeight: '600', color: colors.text, marginTop: 8, marginBottom: 4 },
    input: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 10,
      backgroundColor: colors.background,
      color: colors.text,
    },
    passwordWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      backgroundColor: colors.background,
      paddingLeft: 12,
      paddingRight: 8,
    },
    passwordInput: {
      flex: 1,
      paddingVertical: 10,
      fontSize: 15,
      color: colors.text,
    },
    eyeBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 6,
      paddingVertical: 6,
      borderRadius: 6,
    },
    eyeText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.primary,
    },
    errorBox: {
      marginTop: 12,
      padding: 10,
      borderRadius: 8,
      backgroundColor: colors.dangerBg,
    },
    errorText: { color: colors.danger, fontSize: 13 },
    submitBtn: {
      marginTop: 18,
      backgroundColor: colors.primary,
      paddingVertical: 13,
      borderRadius: 10,
      alignItems: 'center',
    },
    submitText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  });
