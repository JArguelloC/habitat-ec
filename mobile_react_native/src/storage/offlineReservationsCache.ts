import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ReservaHistorial } from '../types';

const CACHE_KEY_PREFIX = 'habitat_ec_reservas_cache_';

export interface CachedReservationsPayload {
  savedAt: string;
  reservas: ReservaHistorial[];
}

function buildKey(userId: string): string {
  return `${CACHE_KEY_PREFIX}${userId}`;
}

export async function saveOfflineReservations(
  userId: string,
  reservas: ReservaHistorial[],
): Promise<void> {
  if (!userId) return;
  try {
    const payload: CachedReservationsPayload = {
      savedAt: new Date().toISOString(),
      reservas,
    };
    await AsyncStorage.setItem(buildKey(userId), JSON.stringify(payload));
  } catch {
    // No bloquear el flujo principal si falla el almacenamiento local
  }
}

export async function loadOfflineReservations(
  userId: string,
): Promise<CachedReservationsPayload | null> {
  if (!userId) return null;
  try {
    const raw = await AsyncStorage.getItem(buildKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedReservationsPayload;
    if (!parsed || !Array.isArray(parsed.reservas)) return null;
    return parsed;
  } catch {
    return null;
  }
}
