import { useRef, useState } from 'react';
import * as Crypto from 'expo-crypto';
import { crearReserva, mensajeDeError } from '../api/client';
import type { CreateOrderPayload, OrdenCreadaResponse } from '../types';

/**
 * Hook de confirmación atómica de reserva (§5.1).
 * Genera la `Idempotency-Key` UNA vez por apertura de la confirmación y la reutiliza
 * ante reintentos por timeout o caída de red para garantizar cero cobros/reservas duplicadas.
 */
export function useConfirmarReserva() {
  const claveRef = useRef<string>(Crypto.randomUUID());
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirmar(payload: CreateOrderPayload): Promise<OrdenCreadaResponse | null> {
    if (enviando) return null; // protege contra doble toque
    setEnviando(true);
    setError(null);
    try {
      const orden = await crearReserva(payload, claveRef.current);
      return orden;
    } catch (e) {
      setError(`${mensajeDeError(e)} Reintenta: no se duplicará tu reserva.`);
      return null;
    } finally {
      setEnviando(false);
    }
  }

  function reiniciarClave(): void {
    claveRef.current = Crypto.randomUUID();
  }

  return { confirmar, enviando, error, reiniciarClave };
}
