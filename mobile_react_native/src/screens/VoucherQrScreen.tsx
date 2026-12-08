import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { AppColors } from '../config';
import { useTheme } from '../context/ThemeContext';
import type { RootStackParamList } from '../navigation/AppNavigator';

type Props = NativeStackScreenProps<RootStackParamList, 'VoucherQr'>;

export default function VoucherQrScreen({ route, navigation }: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const {
    locator,
    alojamientoTitulo,
    habitacionNombre,
    checkInIso,
    checkOutIso,
    totalPrice,
    currency,
    status,
  } = route.params;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.card}>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{status || 'CONFIRMADA'}</Text>
        </View>
        <Text style={styles.title}>{alojamientoTitulo}</Text>
        <Text style={styles.subtitle}>{habitacionNombre}</Text>

        <View style={styles.qrWrap}>
          <QRCode
            value={`BOOKING-RESERVA:${locator}`}
            size={210}
            color="#141A17"
            backgroundColor="#FFFFFF"
          />
        </View>

        <Text style={styles.codeLabel}>Código de Reserva</Text>
        <Text style={styles.codeValue}>{locator}</Text>

        <View style={styles.infoBox}>
          <Text style={styles.infoText}>Check-in: {checkInIso} (desde 14:00)</Text>
          <Text style={styles.infoText}>Check-out: {checkOutIso}</Text>
          <Text style={styles.infoTotal}>
            Total: {currency} {Number(totalPrice).toFixed(2)}
          </Text>
        </View>

        <Pressable
          onPress={() => navigation.navigate('MisReservas')}
          style={styles.primaryBtn}
        >
          <Text style={styles.primaryBtnText}>Ir a Mis Reservas</Text>
        </Pressable>

        <Pressable onPress={() => navigation.popToTop()} style={styles.secondaryBtn}>
          <Text style={styles.secondaryBtnText}>Volver al Catálogo</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    container: { padding: 16, flexGrow: 1, justifyContent: 'center' },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      padding: 20,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: colors.border,
    },
    badge: {
      backgroundColor: colors.successBg,
      paddingHorizontal: 12,
      paddingVertical: 5,
      borderRadius: 999,
      marginBottom: 10,
    },
    badgeText: { color: colors.success, fontWeight: '800', fontSize: 12 },
    title: { fontSize: 19, fontWeight: '800', color: colors.text, textAlign: 'center' },
    subtitle: { fontSize: 14, color: colors.textMuted, marginTop: 2, textAlign: 'center' },
    qrWrap: {
      marginVertical: 20,
      padding: 14,
      backgroundColor: '#FFFFFF',
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
    },
    codeLabel: { fontSize: 12, color: colors.textMuted, fontWeight: '600' },
    codeValue: { fontSize: 20, fontWeight: '800', color: colors.primary, marginTop: 2 },
    infoBox: {
      width: '100%',
      backgroundColor: colors.background,
      borderRadius: 10,
      padding: 12,
      marginTop: 14,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 4,
    },
    infoText: { fontSize: 13, color: colors.text },
    infoTotal: { fontSize: 15, fontWeight: '800', color: colors.primary, marginTop: 4 },
    primaryBtn: {
      width: '100%',
      marginTop: 18,
      backgroundColor: colors.primary,
      paddingVertical: 13,
      borderRadius: 10,
      alignItems: 'center',
    },
    primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
    secondaryBtn: {
      width: '100%',
      marginTop: 10,
      backgroundColor: colors.surfaceMuted,
      paddingVertical: 12,
      borderRadius: 10,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: colors.border,
    },
    secondaryBtnText: { color: colors.text, fontWeight: '700', fontSize: 14 },
  });
