import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import { loginCliente, registrarCliente, setApiAuthToken } from '../api/client';
import type { AuthUsuario } from '../types';

const TOKEN_KEY = 'habitat_ec_jwt_token';
const USER_KEY = 'habitat_ec_user_json';

interface AuthContextValue {
  usuario: AuthUsuario | null;
  token: string | null;
  cargandoSesion: boolean;
  iniciarSesion: (correo: string, password: string) => Promise<AuthUsuario>;
  registrarse: (datos: {
    nombre: string;
    apellido: string;
    correo: string;
    password: string;
    telefono?: string;
  }) => Promise<AuthUsuario>;
  cerrarSesion: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function guardarSeguro(key: string, value: string): Promise<void> {
  try {
    await SecureStore.setItemAsync(key, value);
  } catch {
    // Ignorar en entornos web donde SecureStore no esté disponible
  }
}

async function leerSeguro(key: string): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

async function borrarSeguro(key: string): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(key);
  } catch {
    // Ignorar
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [usuario, setUsuario] = useState<AuthUsuario | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [cargandoSesion, setCargandoSesion] = useState(true);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const savedToken = await leerSeguro(TOKEN_KEY);
      const savedUser = await leerSeguro(USER_KEY);
      if (!mounted) return;
      if (savedToken && savedUser) {
        try {
          const parsedUser = JSON.parse(savedUser) as AuthUsuario;
          setApiAuthToken(savedToken);
          setToken(savedToken);
          setUsuario(parsedUser);
        } catch {
          await borrarSeguro(TOKEN_KEY);
          await borrarSeguro(USER_KEY);
        }
      }
      setCargandoSesion(false);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const persistirSesion = useCallback(async (accessToken: string, user: AuthUsuario) => {
    setApiAuthToken(accessToken);
    setToken(accessToken);
    setUsuario(user);
    await guardarSeguro(TOKEN_KEY, accessToken);
    await guardarSeguro(USER_KEY, JSON.stringify(user));
  }, []);

  const iniciarSesion = useCallback(
    async (correo: string, password: string): Promise<AuthUsuario> => {
      const res = await loginCliente(correo, password);
      await persistirSesion(res.accessToken, res.usuario);
      return res.usuario;
    },
    [persistirSesion],
  );

  const registrarse = useCallback(
    async (datos: {
      nombre: string;
      apellido: string;
      correo: string;
      password: string;
      telefono?: string;
    }): Promise<AuthUsuario> => {
      const res = await registrarCliente(datos);
      await persistirSesion(res.accessToken, res.usuario);
      return res.usuario;
    },
    [persistirSesion],
  );

  const cerrarSesion = useCallback(async () => {
    setApiAuthToken(null);
    setToken(null);
    setUsuario(null);
    await borrarSeguro(TOKEN_KEY);
    await borrarSeguro(USER_KEY);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        usuario,
        token,
        cargandoSesion,
        iniciarSesion,
        registrarse,
        cerrarSesion,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth debe utilizarse dentro de AuthProvider.');
  }
  return ctx;
}
