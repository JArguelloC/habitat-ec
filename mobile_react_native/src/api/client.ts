import axios, { AxiosError } from 'axios';
import * as Crypto from 'expo-crypto';
import { API_URL } from '../config';
import {
  AlojamientoDetalle,
  AuthResponse,
  CalendarioDia,
  CreateOrderPayload,
  extraerLista,
  Json,
  normalizarServicioItem,
  OrdenCreadaResponse,
  OrderPreviewResponse,
  ReservaHistorial,
  ServicioItem,
} from '../types';

export const BASE_URL = API_URL;
const TIMEOUT_LECTURA = 20_000;
const TIMEOUT_RESERVA = 45_000;

let authTokenEnMemoria: string | null = null;
const deviceFingerprint = `rn-${Crypto.randomUUID()}`;

export function setApiAuthToken(token: string | null): void {
  authTokenEnMemoria = token;
}

export const apiClient = axios.create({
  baseURL: BASE_URL,
  timeout: TIMEOUT_LECTURA,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

// Trazabilidad transversal por petición. La Idempotency-Key NO se genera aquí;
// la entrega explícitamente la pantalla/hook para reutilizarla en reintentos.
apiClient.interceptors.request.use((config) => {
  config.headers.set('X-Correlation-Id', Crypto.randomUUID());
  config.headers.set('X-Device-Fingerprint', deviceFingerprint);
  if (authTokenEnMemoria) {
    config.headers.set('Authorization', `Bearer ${authTokenEnMemoria}`);
  }
  return config;
});

/** Mensaje legible de un error: `detail`/`message`/`title` de RFC 7807 o NestJS, timeout o red. */
export function mensajeDeError(e: unknown): string {
  const err = e as AxiosError<{ detail?: string; message?: string | string[]; title?: string }>;
  if (err?.code === 'ECONNABORTED') {
    return 'El servidor tardó demasiado en responder.';
  }
  if (err?.response?.data) {
    const d = err.response.data;
    if (d.detail) return d.detail;
    if (Array.isArray(d.message)) return d.message.join(' • ');
    if (d.message) return d.message;
    if (d.title) return d.title;
    return `Error del servidor (HTTP ${err.response.status}).`;
  }
  return 'No se pudo conectar con el servidor. Revisa tu conexión.';
}

const MOBILE_CATALOG_GRAPHQL_QUERY = `
  query MobileCatalogoCompacto {
    alojamientos {
      alojamientoId
      titulo
      ciudad
      tipo
      calificacionPromedio
      totalResenas
      precioBaseNoche
      moneda
      portadaUrl
    }
  }
`;

/**
 * Catálogo público vía BFF GraphQL (sin over-fetching en red móvil),
 * con fallback automático a REST GET /alojamientos.
 */
export async function getCatalogo(): Promise<ServicioItem[]> {
  try {
    const { data } = await apiClient.post<{
      data?: { alojamientos?: unknown[] };
    }>('/graphql', { query: MOBILE_CATALOG_GRAPHQL_QUERY });
    const gqlList = data?.data?.alojamientos;
    if (Array.isArray(gqlList) && gqlList.length > 0) {
      return extraerLista(gqlList).map(normalizarServicioItem);
    }
  } catch {
    // Fallback elegante hacia REST /alojamientos si GraphQL no responde
  }
  const { data } = await apiClient.get<unknown>('/alojamientos');
  return extraerLista(data).map(normalizarServicioItem);
}

/** Búsqueda filtrada en vivo en el backend. */
export async function buscarCatalogo(filtros: {
  checkin?: string;
  checkout?: string;
  adultos?: number;
  habitaciones?: number;
}): Promise<ServicioItem[]> {
  const { data } = await apiClient.post<unknown>('/alojamientos/search', filtros);
  return extraerLista(data).map(normalizarServicioItem);
}

/** Ficha completa de un alojamiento (fotos, facilidades, reglas, productos y contratos 5FN). */
export async function getDetalleAlojamiento(alojamientoId: string | number): Promise<AlojamientoDetalle> {
  const { data } = await apiClient.get<Json>(`/alojamientos/${encodeURIComponent(String(alojamientoId))}`);
  const al = (data.alojamiento ?? {}) as AlojamientoDetalle['alojamiento'];
  const rawContratos = Array.isArray(data.contratos)
    ? data.contratos
    : Array.isArray(data.contratos5FN)
      ? data.contratos5FN
      : [];

  return {
    alojamiento: al,
    fotos: Array.isArray(data.fotos) ? (data.fotos as AlojamientoDetalle['fotos']) : [],
    facilidades: Array.isArray(data.facilidades)
      ? (data.facilidades as AlojamientoDetalle['facilidades'])
      : [],
    reglas: Array.isArray(data.reglas) ? (data.reglas as AlojamientoDetalle['reglas']) : [],
    productos: Array.isArray(data.productos) ? (data.productos as AlojamientoDetalle['productos']) : [],
    contratos: rawContratos as AlojamientoDetalle['contratos'],
  };
}

/** Disponibilidad diaria de una habitación entre dos fechas ISO. */
export async function getCalendarioProducto(
  productoId: string,
  inicio: string,
  fin: string,
): Promise<CalendarioDia[]> {
  const { data } = await apiClient.get<CalendarioDia[]>(
    `/ordenes/calendario/${encodeURIComponent(productoId)}`,
    { params: { inicio, fin } },
  );
  return Array.isArray(data) ? data : [];
}

/** Bloqueo temporal (Hold 15 min) con cotización oficial del servidor. */
export async function crearHoldPreview(payload: {
  alojamientoId: number;
  productoId: string;
  checkin: string;
  checkout: string;
  adultos: number;
  ninos?: number;
  cuartos?: number;
}): Promise<OrderPreviewResponse> {
  const { data } = await apiClient.post<OrderPreviewResponse>('/ordenes/preview', payload);
  return data;
}

/** Reserva atómica directa con Idempotency-Key reutilizada y timeout de 45 segundos. */
export async function crearReserva(
  payload: CreateOrderPayload,
  idempotencyKey: string,
): Promise<OrdenCreadaResponse> {
  const { data } = await apiClient.post<OrdenCreadaResponse>('/ordenes/create', payload, {
    timeout: TIMEOUT_RESERVA,
    headers: { 'Idempotency-Key': idempotencyKey },
  });
  return data;
}

/** Historial de reservas del viajero autenticado (requiere JWT Bearer). */
export async function getMisReservas(): Promise<ReservaHistorial[]> {
  const { data } = await apiClient.get<ReservaHistorial[]>('/ordenes/mis-reservas');
  return Array.isArray(data) ? data : [];
}

/** Cancelación compensatoria Saga con Idempotency-Key y timeout de 45 segundos. */
export async function cancelarReserva(
  orderId: string,
  idempotencyKey: string,
): Promise<{ mensaje: string; orderId: string; status: string }> {
  const { data } = await apiClient.post<{ mensaje: string; orderId: string; status: string }>(
    `/ordenes/${encodeURIComponent(orderId)}/cancelar`,
    undefined,
    {
      timeout: TIMEOUT_RESERVA,
      headers: { 'Idempotency-Key': idempotencyKey },
    },
  );
  return data;
}

export async function loginCliente(correo: string, password: string): Promise<AuthResponse> {
  const { data } = await apiClient.post<AuthResponse>('/auth/login', {
    correo: correo.trim().toLowerCase(),
    password,
  });
  return data;
}

export async function registrarCliente(payload: {
  nombre: string;
  apellido: string;
  correo: string;
  password: string;
  telefono?: string;
}): Promise<AuthResponse> {
  const body: Record<string, string> = {
    nombre: payload.nombre.trim(),
    apellido: payload.apellido.trim(),
    correo: payload.correo.trim().toLowerCase(),
    password: payload.password,
  };
  if (payload.telefono && payload.telefono.trim()) {
    body.telefono = payload.telefono.trim();
  }
  const { data } = await apiClient.post<AuthResponse>('/auth/registro-cliente', body);
  return data;
}
