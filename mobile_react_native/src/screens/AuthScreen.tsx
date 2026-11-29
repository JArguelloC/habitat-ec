import React, { useState } from 'react';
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
import { COLORS } from '../config';
import { mensajeDeError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { RootStackParamList } from '../navigation/AppNavigator';

type Props = NativeStackScreenProps<RootStackParamList, 'Auth'>;

export default function AuthScreen({ navigation }: Props) {
  const { iniciarSesion, registrarse } = useAuth();
  const [modo, setModo] = useState<'login' | 'register'>('login');
  const [nombre, setNombre] = useState('');
  const [apellido, setApellido] = useState('');
  const [correo, setCorreo] = useState('');
  const [password, setPassword] = useState('');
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
      navigation.goBack();
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: COLORS.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <Text style={styles.title}>
            {modo === 'login' ? 'Iniciar Sesión' : 'Crear Cuenta de Viajero'}
          </Text>
          <Text style={styles.subtitle}>
            Accede para vincular tus reservas y consultar tu historial y vouchers QR.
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
                placeholderTextColor={COLORS.textMuted}
              />
              <Text style={styles.label}>Apellido</Text>
              <TextInput
                style={styles.input}
                value={apellido}
                onChangeText={setApellido}
                placeholder="Ej. Paredes"
                placeholderTextColor={COLORS.textMuted}
              />
              <Text style={styles.label}>Teléfono Ecuador (opcional)</Text>
              <TextInput
                style={styles.input}
                value={telefono}
                onChangeText={setTelefono}
                placeholder="Ej. 0981122334"
                keyboardType="phone-pad"
                placeholderTextColor={COLORS.textMuted}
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
            placeholderTextColor={COLORS.textMuted}
          />

          <Text style={styles.label}>Contraseña</Text>
          <TextInput
            style={styles.input}
            value={password}
            onChangeText={setPassword}
            placeholder={modo === 'register' ? 'Mínimo 8 caracteres' : 'Tu contraseña'}
            secureTextEntry
            placeholderTextColor={COLORS.textMuted}
          />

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

const styles = StyleSheet.create({
  container: { padding: 16, flexGrow: 1, justifyContent: 'center' },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  title: { fontSize: 20, fontWeight: '800', color: COLORS.text, marginBottom: 4 },
  subtitle: { fontSize: 13, color: COLORS.textMuted, marginBottom: 14 },
  switchRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  switchBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    backgroundColor: COLORS.surfaceMuted,
  },
  switchBtnActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  switchText: { color: COLORS.text, fontWeight: '600' },
  switchTextActive: { color: '#FFFFFF' },
  label: { fontSize: 13, fontWeight: '600', color: COLORS.text, marginTop: 8, marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: COLORS.background,
    color: COLORS.text,
  },
  errorBox: {
    marginTop: 12,
    padding: 10,
    borderRadius: 8,
    backgroundColor: COLORS.dangerBg,
  },
  errorText: { color: COLORS.danger, fontSize: 13 },
  submitBtn: {
    marginTop: 18,
    backgroundColor: COLORS.primary,
    paddingVertical: 13,
    borderRadius: 10,
    alignItems: 'center',
  },
  submitText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
});
