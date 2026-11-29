import React from 'react';
import { Pressable, Text } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { COLORS } from '../config';
import type { HabitacionProducto, OrderPreviewResponse, ServicioItem } from '../types';
import CatalogoScreen from '../screens/CatalogoScreen';
import DetalleScreen from '../screens/DetalleScreen';
import ConfirmacionScreen from '../screens/ConfirmacionScreen';
import VoucherQrScreen from '../screens/VoucherQrScreen';
import MisReservasScreen from '../screens/MisReservasScreen';
import AuthScreen from '../screens/AuthScreen';

export type RootStackParamList = {
  Catalogo: undefined;
  Detalle: { servicio: ServicioItem };
  Confirmacion: {
    alojamientoId: number;
    alojamientoTitulo: string;
    ciudad: string;
    producto: HabitacionProducto;
    checkInIso: string;
    checkOutIso: string;
    noches: number;
    adultos: number;
    ninos: number;
    cuartos: number;
    preview: OrderPreviewResponse;
    canalProtocolo: string;
    politicaCodigo: string;
  };
  VoucherQr: {
    locator: string;
    orderId: string;
    alojamientoTitulo: string;
    habitacionNombre: string;
    checkInIso: string;
    checkOutIso: string;
    totalPrice: number;
    currency: string;
    status: string;
  };
  MisReservas: undefined;
  Auth: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function AppNavigator() {
  return (
    <NavigationContainer>
      <Stack.Navigator
        initialRouteName="Catalogo"
        screenOptions={{
          headerStyle: { backgroundColor: COLORS.surface },
          headerTintColor: COLORS.text,
          headerTitleStyle: { fontWeight: '700' },
          contentStyle: { backgroundColor: COLORS.background },
        }}
      >
        <Stack.Screen
          name="Catalogo"
          component={CatalogoScreen}
          options={({ navigation }) => ({
            title: 'Hábitat EC',
            headerRight: () => (
              <Pressable
                onPress={() => navigation.navigate('MisReservas')}
                style={{
                  backgroundColor: COLORS.surfaceMuted,
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                  borderRadius: 8,
                  borderWidth: 1,
                  borderColor: COLORS.border,
                }}
              >
                <Text style={{ color: COLORS.primary, fontWeight: '700', fontSize: 13 }}>
                  Mis Reservas
                </Text>
              </Pressable>
            ),
          })}
        />
        <Stack.Screen
          name="Detalle"
          component={DetalleScreen}
          options={{ title: 'Detalle del Alojamiento' }}
        />
        <Stack.Screen
          name="Confirmacion"
          component={ConfirmacionScreen}
          options={{ title: 'Confirmar Reserva' }}
        />
        <Stack.Screen
          name="VoucherQr"
          component={VoucherQrScreen}
          options={{ title: 'Voucher de Reserva' }}
        />
        <Stack.Screen
          name="MisReservas"
          component={MisReservasScreen}
          options={{ title: 'Mis Reservas' }}
        />
        <Stack.Screen
          name="Auth"
          component={AuthScreen}
          options={{ title: 'Cuenta de Viajero' }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
