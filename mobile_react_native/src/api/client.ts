import axios, { AxiosError } from 'axios';
import * as Crypto from 'expo-crypto';
import { API_URL } from '../config';
import {
  ActualizarAlojamientoPayload,
  AlojamientoDetalle,
  AuditoriaForenseItem,
  AuthResponse,
  CalendarioDia,
  CheckinPushResponse,
  CiudadCatalogoOpt,
  CreateOrderPayload,
  CrearAlojamientoPayload,
  CrearCuentaBancariaPayload,
  CrearProductoHabitacionPayload,
  extraerLista,
  FacilidadCatalogoOpt,
  GlobalUserItem,
  HostPropertyItem,
  Json,
  LiquidacionItem,
  normalizarServicioItem,
  OrdenCreadaResponse,
  OrderPreviewResponse,
  OutboxEventItem,
  PlanAlimenticioOpt,
  ReceptionOrderItem,
  ReglaCatalogoOpt,
  ReservaHistorial,
  RoomStatesResponse,
  ServicioItem,
  TipoCatalogoOpt,
  WebhookSubItem,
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
  /** Normaliza habitaciones heterogéneas (camelCase o snake_case) enviadas por productosHabitacion */
  const rawProds = Array.isArray(data.productosHabitacion)
    ? data.productosHabitacion
    : Array.isArray(data.productos)
      ? data.productos
      : Array.isArray(data.habitaciones)
        ? data.habitaciones
        : [];

  const productosNormalizados: AlojamientoDetalle['productos'] = rawProds
    .filter((item): item is Json => typeof item === 'object' && item !== null)
    .map((p) => ({
      productoId: String(p.productoId ?? p.producto_id ?? ''),
      nombreProducto: String(p.nombreProducto ?? p.nombre_producto ?? 'Habitación Estándar'),
      capacidadAdultos: Number(p.capacidadAdultos ?? p.capacidad_adultos ?? 2),
      capacidadNinos: Number(p.capacidadNinos ?? p.capacidad_ninos ?? 0),
      cantidadCuartosInventario: Number(
        p.cantidadCuartosInventario ?? p.cantidad_cuartos_inventario ?? p.stock_total ?? 1,
      ),
      precioBaseNoche: Number(p.precioBaseNoche ?? p.precio_base_noche ?? p.precio_base_noche_usd ?? 0),
      activo: p.activo === undefined ? true : Boolean(p.activo),
      camas: String(p.camas ?? p.cama ?? '1 Cama Matrimonial (2 plazas)'),
      codigoMealPlan: String(p.codigoMealPlan ?? p.codigo_meal_plan ?? 'ROOM_ONLY'),
      mealPlanNombre: String(p.mealPlanNombre ?? p.plan_alimenticio ?? 'Solo Alojamiento'),
    }))
    .filter((p) => p.productoId.length > 0);

  const rawContratos = Array.isArray(data.contratosValidos5FN)
    ? data.contratosValidos5FN
    : Array.isArray(data.contratos5FN)
      ? data.contratos5FN
      : Array.isArray(data.contratos)
        ? data.contratos
        : [];

  return {
    alojamiento: al,
    fotos: Array.isArray(data.fotos) ? (data.fotos as AlojamientoDetalle['fotos']) : [],
    facilidades: Array.isArray(data.facilidades)
      ? (data.facilidades as AlojamientoDetalle['facilidades'])
      : [],
    reglas: Array.isArray(data.reglas) ? (data.reglas as AlojamientoDetalle['reglas']) : [],
    productos: productosNormalizados,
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

// ============================================================================
// PANEL ANFITRIÓN (ADMIN / SUPERADMIN) + COMUNICACIÓN B2B BOOKING CENTRAL
// ============================================================================

export async function getMisAlojamientosAdmin(): Promise<HostPropertyItem[]> {
  const { data } = await apiClient.get<HostPropertyItem[]>('/admin/alojamientos');
  return Array.isArray(data) ? data : [];
}

export async function getEstadosHabitacionesAdmin(
  alojamientoId: number,
): Promise<RoomStatesResponse> {
  const { data } = await apiClient.get<RoomStatesResponse>(
    `/admin/alojamientos/${alojamientoId}/habitaciones/estados`,
  );
  return data;
}

export async function confirmarLimpiezaHabitacionAdmin(
  alojamientoId: number,
  productoId: string,
): Promise<{ mensaje: string }> {
  const { data } = await apiClient.patch<{ mensaje: string }>(
    `/admin/alojamientos/${alojamientoId}/habitaciones/${encodeURIComponent(productoId)}/limpieza`,
  );
  return data;
}

export async function cambiarEstadoLimpiezaAdmin(
  alojamientoId: number,
  productoId: string,
  estado: 'DISPONIBLE' | 'EN_RESERVA' | 'EN_LIMPIEZA' | 'MANTENIMIENTO',
): Promise<{ mensaje: string }> {
  const { data } = await apiClient.patch<{ mensaje: string }>(
    `/admin/alojamientos/${alojamientoId}/habitaciones/${encodeURIComponent(productoId)}/estado`,
    { estado },
  );
  return data;
}

export async function getRecepcionOrdenesAdmin(
  alojamientoId?: number,
): Promise<ReceptionOrderItem[]> {
  const { data } = await apiClient.get<ReceptionOrderItem[]>('/admin/ordenes/recepcion', {
    params: alojamientoId ? { alojamientoId } : undefined,
  });
  return Array.isArray(data) ? data : [];
}

export async function confirmarCheckinAdmin(
  orderId: string,
  body: {
    documento_titular: string;
    huespedes_reales: number;
    admin_id?: string;
    observaciones?: string;
  },
): Promise<CheckinPushResponse> {
  const { data } = await apiClient.post<CheckinPushResponse>(
    `/admin/ordenes/${encodeURIComponent(orderId)}/checkin`,
    body,
    { timeout: TIMEOUT_RESERVA },
  );
  return data;
}

export async function confirmarCheckoutAdmin(
  orderId: string,
  observaciones?: string,
): Promise<{ mensaje: string }> {
  const { data } = await apiClient.post<{ mensaje: string }>(
    `/admin/ordenes/${encodeURIComponent(orderId)}/checkout`,
    { observaciones },
    { timeout: TIMEOUT_RESERVA },
  );
  return data;
}

export async function cancelarOrdenMostradorAdmin(
  orderId: string,
  motivo?: string,
): Promise<{ mensaje?: string }> {
  const { data } = await apiClient.post<{ mensaje?: string }>(
    `/admin/ordenes/${encodeURIComponent(orderId)}/cancelar`,
    { motivo },
    { timeout: TIMEOUT_RESERVA },
  );
  return data;
}

export async function getLiquidacionesAdmin(
  alojamientoId?: number,
): Promise<LiquidacionItem[]> {
  const { data } = await apiClient.get<LiquidacionItem[]>('/pagos/liquidaciones', {
    params: alojamientoId ? { alojamientoId } : undefined,
  });
  return Array.isArray(data) ? data : [];
}

export async function aprobarTransferenciaAdmin(orderId: string): Promise<void> {
  await apiClient.post(`/ordenes/${encodeURIComponent(orderId)}/aprobar-transferencia`);
}

export async function rechazarTransferenciaAdmin(orderId: string): Promise<void> {
  await apiClient.post(`/ordenes/${encodeURIComponent(orderId)}/rechazar-transferencia`);
}

// ============================================================================
// CONSOLA SUPERADMIN (RBAC GLOBAL, OUTBOX & AUDITORÍA FORENSE)
// ============================================================================

export async function getUsuariosSuperadmin(): Promise<GlobalUserItem[]> {
  const { data } = await apiClient.get<GlobalUserItem[]>('/usuarios');
  return Array.isArray(data) ? data : [];
}

export async function toggleEstadoUsuarioSuperadmin(
  usuarioId: string,
  activo: boolean,
): Promise<{ mensaje: string }> {
  const { data } = await apiClient.patch<{ mensaje: string }>(
    `/usuarios/${encodeURIComponent(usuarioId)}/estado`,
    { activo },
  );
  return data;
}

export async function crearAdminSuperadmin(payload: {
  nombre: string;
  apellido: string;
  correo: string;
  password: string;
  telefono?: string;
  cedulaRuc?: string;
}): Promise<unknown> {
  const { data } = await apiClient.post('/superadmin/crear-admin', {
    ...payload,
    scopeRecursoCodigo: 'TENANT_ALL',
  });
  return data;
}

export async function getOutboxSuperadmin(
  estado?: string,
  limite = 30,
): Promise<OutboxEventItem[]> {
  const { data } = await apiClient.get<OutboxEventItem[]>('/auditoria/outbox', {
    params: { ...(estado ? { estado } : {}), limite },
  });
  return Array.isArray(data) ? data : [];
}

export async function despacharOutboxSuperadmin(): Promise<{
  mensaje: string;
  eventosProcesados: number;
}> {
  const { data } = await apiClient.post<{
    mensaje: string;
    eventosProcesados: number;
  }>('/auditoria/outbox/despachar', undefined, { timeout: TIMEOUT_RESERVA });
  return data;
}

export async function getAuditoriaForenseSuperadmin(
  limite = 25,
): Promise<AuditoriaForenseItem[]> {
  const { data } = await apiClient.get<AuditoriaForenseItem[]>('/auditoria/forense', {
    params: { limite },
  });
  return Array.isArray(data) ? data : [];
}

export async function getWebhooksSuperadmin(): Promise<WebhookSubItem[]> {
  const { data } = await apiClient.get<WebhookSubItem[]>('/webhooks');
  return Array.isArray(data) ? data : [];
}

// ============================================================================
// CATÁLOGOS Y WIZARD DE 4 PASOS PARA CREAR ALOJAMIENTO (ADMIN / SUPERADMIN)
// ============================================================================

export async function getWizardCatalogos(): Promise<{
  ciudades: CiudadCatalogoOpt[];
  tipos: TipoCatalogoOpt[];
  facilidades: FacilidadCatalogoOpt[];
  reglas: ReglaCatalogoOpt[];
  planes: PlanAlimenticioOpt[];
}> {
  const [cRes, tRes, fRes, rRes, pRes] = await Promise.all([
    apiClient.get<CiudadCatalogoOpt[]>('/catalogos/ciudades'),
    apiClient.get<TipoCatalogoOpt[]>('/catalogos/tipos-alojamiento'),
    apiClient.get<FacilidadCatalogoOpt[]>('/catalogos/facilidades'),
    apiClient.get<ReglaCatalogoOpt[]>('/catalogos/reglas-convivencia'),
    apiClient.get<PlanAlimenticioOpt[]>('/catalogos/planes-alimenticios'),
  ]);
  return {
    ciudades: Array.isArray(cRes.data) ? cRes.data : [],
    tipos: Array.isArray(tRes.data) ? tRes.data : [],
    facilidades: Array.isArray(fRes.data) ? fRes.data : [],
    reglas: Array.isArray(rRes.data) ? rRes.data : [],
    planes: Array.isArray(pRes.data) ? pRes.data : [],
  };
}

export async function crearAlojamientoAdmin(
  payload: CrearAlojamientoPayload,
): Promise<{ mensaje: string; alojamiento: { alojamientoId: number } }> {
  const { data } = await apiClient.post<{
    mensaje: string;
    alojamiento: { alojamientoId: number };
  }>('/admin/alojamientos', payload, { timeout: TIMEOUT_RESERVA });
  return data;
}

export async function agregarFotosAlojamientoAdmin(
  alojamientoId: number,
  urls: string[],
): Promise<void> {
  await apiClient.post(
    `/admin/alojamientos/${alojamientoId}/fotos`,
    { urls },
    { timeout: TIMEOUT_RESERVA },
  );
}

export async function asignarFacilidadesAdmin(
  alojamientoId: number,
  facilidadIds: number[],
): Promise<void> {
  await apiClient.post(`/admin/alojamientos/${alojamientoId}/facilidades`, {
    facilidadIds,
  });
}

export async function asignarReglasAdmin(
  alojamientoId: number,
  reglaIds: number[],
): Promise<void> {
  await apiClient.post(`/admin/alojamientos/${alojamientoId}/reglas`, {
    reglaIds,
  });
}

export async function crearProductoHabitacionAdmin(
  alojamientoId: number,
  payload: CrearProductoHabitacionPayload,
): Promise<void> {
  await apiClient.post(
    `/admin/alojamientos/${alojamientoId}/productos`,
    payload,
    { timeout: TIMEOUT_RESERVA },
  );
}

export async function agregarCuentaBancariaAdmin(
  alojamientoId: number,
  payload: CrearCuentaBancariaPayload,
): Promise<unknown> {
  const { data } = await apiClient.post(
    `/admin/alojamientos/${alojamientoId}/cuentas-bancarias`,
    payload,
  );
  return data;
}

export async function configurarContratos5FNAdmin(
  alojamientoId: number,
  canalIds: number[],
  politicaIds: number[],
): Promise<void> {
  await apiClient.post(`/admin/alojamientos/${alojamientoId}/contratos-5fn`, {
    canalIds,
    politicaIds,
  });
}

export async function actualizarAlojamientoAdmin(
  alojamientoId: number,
  payload: ActualizarAlojamientoPayload,
): Promise<unknown> {
  const { data } = await apiClient.patch(
    `/admin/alojamientos/${alojamientoId}`,
    payload,
    { timeout: TIMEOUT_RESERVA },
  );
  return data;
}

export async function pausarAlojamientoAdmin(
  alojamientoId: number,
  motivo = 'Pausado temporalmente por el anfitrión desde app móvil',
): Promise<{ mensaje?: string; message?: string }> {
  const { data } = await apiClient.patch<{ mensaje?: string; message?: string }>(
    `/admin/alojamientos/${alojamientoId}/baja`,
    { estadoObjetivo: 'PAUSADO', motivo },
    { timeout: TIMEOUT_RESERVA },
  );
  return data;
}

export async function eliminarAlojamientoDefinitivoAdmin(
  alojamientoId: number,
): Promise<{ mensaje?: string; message?: string }> {
  const { data } = await apiClient.delete<{ mensaje?: string; message?: string }>(
    `/admin/alojamientos/${alojamientoId}/force`,
    { timeout: TIMEOUT_RESERVA },
  );
  return data;
}
