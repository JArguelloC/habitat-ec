import React from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { DarkTheme, DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import ThemeToggleButton from '../components/ThemeToggleButton';
import type { HabitacionProducto, OrderPreviewResponse, ServicioItem } from '../types';
import CatalogoScreen from '../screens/CatalogoScreen';
import DetalleScreen from '../screens/DetalleScreen';
import ConfirmacionScreen from '../screens/ConfirmacionScreen';
import VoucherQrScreen from '../screens/VoucherQrScreen';
import MisReservasScreen from '../screens/MisReservasScreen';
import AuthScreen from '../screens/AuthScreen';
import AdminDashboardScreen from '../screens/AdminDashboardScreen';
import SuperadminDashboardScreen from '../screens/SuperadminDashboardScreen';
import CrearAlojamientoWizardScreen from '../screens/CrearAlojamientoWizardScreen';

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
  AdminDashboard: undefined;
  SuperadminDashboard: undefined;
  CrearAlojamientoWizard: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function AppNavigator() {
  const { usuario, token, cargandoSesion } = useAuth();
  const { isDark, colors } = useTheme();

  const navTheme = {
    ...(isDark ? DarkTheme : DefaultTheme),
    colors: {
      ...(isDark ? DarkTheme.colors : DefaultTheme.colors),
      background: colors.background,
      card: colors.surface,
      text: colors.text,
      border: colors.border,
      primary: colors.primary,
    },
  };

  const sharedScreenOptions = {
    headerStyle: { backgroundColor: colors.surface },
    headerTintColor: colors.text,
    headerTitleStyle: { fontWeight: '700' as const },
    contentStyle: { backgroundColor: colors.background },
    headerRight: () => <ThemeToggleButton />,
  };

  if (cargandoSesion) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.background,
        }}
      >
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={{ marginTop: 10, color: colors.textMuted, fontSize: 13 }}>
          Verificando sesión RBAC...
        </Text>
      </View>
    );
  }

  if (!token || !usuario) {
    return (
      <NavigationContainer theme={navTheme}>
        <Stack.Navigator
          initialRouteName="Auth"
          screenOptions={sharedScreenOptions}
        >
          <Stack.Screen
            name="Auth"
            component={AuthScreen}
            options={{ title: 'Hábitat EC · Acceso' }}
          />
        </Stack.Navigator>
      </NavigationContainer>
    );
  }

  const roles = Array.isArray(usuario.roles) ? usuario.roles : [];
  const isSuperadmin = roles.includes('SUPERADMIN');
  const isAdmin = isSuperadmin || roles.includes('ADMIN');
  const initialRoute: keyof RootStackParamList = isSuperadmin
    ? 'SuperadminDashboard'
    : isAdmin
      ? 'AdminDashboard'
      : 'Catalogo';

  return (
    <NavigationContainer key={usuario.usuarioId} theme={navTheme}>
      <Stack.Navigator
        initialRouteName={initialRoute}
        screenOptions={sharedScreenOptions}
      >
        {isSuperadmin ? (
          <Stack.Screen
            name="SuperadminDashboard"
            component={SuperadminDashboardScreen}
            options={{ title: 'Consola Superanfitrión' }}
          />
        ) : null}

        {isAdmin ? (
          <>
            <Stack.Screen
              name="AdminDashboard"
              component={AdminDashboardScreen}
              options={{ title: 'Panel de Anfitrión' }}
            />
            <Stack.Screen
              name="CrearAlojamientoWizard"
              component={CrearAlojamientoWizardScreen}
              options={{ title: 'Publicar Alojamiento (4 Pasos)' }}
            />
          </>
        ) : null}

        <Stack.Screen
          name="Catalogo"
          component={CatalogoScreen}
          options={({ navigation }) => ({
            title: 'Hábitat EC',
            headerRight: () => (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Pressable
                  onPress={() => navigation.navigate('MisReservas')}
                  style={{
                    backgroundColor: colors.surfaceMuted,
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 8,
                    borderWidth: 1,
                    borderColor: colors.border,
                  }}
                >
                  <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 12 }}>
                    Mis Reservas
                  </Text>
                </Pressable>
                <ThemeToggleButton />
              </View>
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
      </Stack.Navigator>
    </NavigationContainer>
  );
}
