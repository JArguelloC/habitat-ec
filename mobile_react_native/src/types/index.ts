export interface ServicioItem {
  id: string;
  nombre: string;
  precio: number | null; // null = "Precio no disponible" (nunca se inventa)
  imagenUrl: string | null;
  cuposDisponibles: number | null; // null = no informado
  proveedor: string | null;
  ciudad: string | null;
  tipoNombre: string | null;
  calificacionPromedio: number | null;
  totalResenas: number | null;
  maxAdultos: number | null;
  descripcion: string | null;
}

export interface AlojamientoFoto {
  foto_id: number;
  url_imagen: string;
  orden: number;
  es_portada: boolean;
}

export interface AlojamientoFacilidad {
  facilidad_id: number;
  codigo: string;
  nombre: string;
  es_sostenible: boolean;
}

export interface AlojamientoRegla {
  regla_id: number;
  codigo: string;
  descripcion: string;
}

export interface HabitacionProducto {
  productoId: string;
  nombreProducto: string;
  capacidadAdultos: number;
  capacidadNinos: number;
  cantidadCuartosInventario: number;
  precioBaseNoche: number;
  activo: boolean;
  camas: string;
  codigoMealPlan: string;
  mealPlanNombre: string;
}

export interface Contrato5FN {
  canal_id: number;
  codigo_protocolo: string;
  politica_id: number;
  codigo_politica: string;
  porcentaje_reembolso: number;
  horas_anticipacion: number;
}

export interface AlojamientoDetalle {
  alojamiento: {
    alojamiento_id: number;
    titulo: string;
    descripcion: string;
    direccion: string;
    ciudad: string;
    provincia: string;
    region: string;
    pais: string;
    horaCheckin: string;
    horaCheckout: string;
    calificacion_promedio: number;
    total_resenas: number;
    tipo_alojamiento: string;
    anfitrion_nombre: string;
  };
  fotos: AlojamientoFoto[];
  facilidades: AlojamientoFacilidad[];
  reglas: AlojamientoRegla[];
  productos: HabitacionProducto[];
  contratos: Contrato5FN[];
}

export interface CalendarioDia {
  productoId: string;
  fecha: string;
  estadoDia: string;
  tarifaNoche: number;
  cuartosTotales: number;
  cuartosDisponibles: number;
}

export interface OrderPreviewResponse {
  orderPreviewId: string;
  subtotal: number;
  iva: number;
  totalPrice: number;
  currency: string;
  expiresAt: string;
}

export interface CreateOrderPayload {
  orderPreviewId: string;
  paymentReference?: string;
  metodoPago?: string;
  ultimosCuatro?: string;
  customer: {
    nombre: string;
    apellido: string;
    email: string;
  };
  canalProtocolo?: string;
  politicaCodigo?: string;
}

export interface OrdenCreadaResponse {
  mensaje: string;
  orderId: string;
  locator: string;
  status: string;
  totalPrice: number;
  currency: string;
  creationDate: string;
}

export interface ReservaHistorial {
  order_id: string;
  locator: string;
  status: string;
  checkin: string;
  checkout: string;
  noches: number;
  number_of_adults: number;
  number_of_rooms: number;
  currency: string;
  total_price: number;
  creation_date: string;
  alojamiento_id: number;
  alojamiento_titulo: string;
  alojamiento_direccion: string;
  producto_id: string;
  nombre_producto: string;
  politica_cancelacion: string;
}

export interface AuthUsuario {
  usuarioId: string;
  nombre: string;
  apellido: string;
  correo: string;
  roles: string[];
}

export interface AuthResponse {
  accessToken: string;
  usuario: AuthUsuario;
  mensaje?: string;
}

export interface HostPropertyItem {
  alojamientoId: number;
  titulo: string;
  descripcion?: string;
  direccion?: string;
  ciudadId?: number;
  tipoId?: number;
  latitud?: number | string | null;
  longitud?: number | string | null;
  horaCheckin?: string;
  horaCheckout?: string;
  ciudad: string;
  tipo: string;
  estadoOperativo: string;
  activo: boolean;
  precioBaseNoche: number | string;
  totalCuartos: number | string;
  totalTiposHabitacion?: number;
  portadaUrl?: string | null;
}

export interface RoomUnitReserva {
  orderId: string;
  locator: string;
  rawLocator?: string;
  externalOrderId?: string | null;
  status: string;
  checkin: string;
  checkout: string;
  adultos?: number;
  numberOfRooms?: number;
  roomSlotIndex?: number;
  roomSlotTotal?: number;
  huesped: string;
  correo?: string | null;
}

export interface RoomUnitItem {
  unitId: string;
  unitIndex: number;
  unitNumber: string;
  estadoLimpieza: 'DISPONIBLE' | 'HOSPEDADO' | 'EN_RESERVA' | 'EN_LIMPIEZA' | 'MANTENIMIENTO' | string;
  reservaActual?: RoomUnitReserva | null;
  cancelInfo?: {
    locator: string;
    motivo?: string;
    solicitadoPor?: string;
  } | null;
  ultimaLimpiezaAt?: string | null;
}

export interface RoomStatusItem {
  productoId: string;
  nombreProducto: string;
  capacidadAdultos?: number;
  capacidadNinos?: number;
  camas?: string;
  moneda?: string;
  stockTotal?: number;
  disponiblesCount?: number;
  hospedadoCount?: number;
  enReservaCount?: number;
  enLimpiezaCount?: number;
  mantenimientoCount?: number;
  estadoLimpieza: string;
  precioBaseNoche?: number | string;
  unidades?: RoomUnitItem[];
}

export interface RoomStatesResponse {
  alojamientoId: number;
  alojamientoTitulo: string;
  totalHabitaciones: number;
  totalDisponibles: number;
  totalHospedadas: number;
  totalEnReserva: number;
  totalEnLimpieza: number;
  totalMantenimiento: number;
  habitaciones: RoomStatusItem[];
}

export interface ReceptionOrderItem {
  order_id: string;
  locator: string;
  external_order_id?: string | null;
  status: string;
  checkin: string;
  checkout: string;
  noches: number;
  number_of_adults: number;
  number_of_rooms: number;
  total_price: number | string;
  currency: string;
  alojamiento_id: number;
  alojamiento_titulo: string;
  producto_id: string;
  habitacion_nombre: string;
  huesped_nombre: string;
  huesped_correo: string;
  huesped_identificacion?: string;
  checked_in_at?: string | null;
  checkin_observaciones?: string | null;
}

export interface CheckinPushResponse {
  mensaje: string;
  orderId: string;
  locator: string;
  external_order_id?: string | null;
  estado: string;
  bookingCentralNotificado?: boolean;
  bookingPushDetalle?: {
    notified?: boolean;
    statusCode?: number | null;
    endpoint?: string;
  };
}

export interface LiquidacionItem {
  liquidacion_id: number;
  order_id: string;
  alojamiento_id: number;
  monto_bruto: number | string;
  comision_plataforma: number | string;
  monto_neto_pagar: number | string;
  estado_liquidacion: string;
  fecha_liquidacion?: string | null;
  orden_localizador: string;
  orden_estado: string;
  comprobante_url?: string | null;
  metodo_pago?: string | null;
  alojamiento_titulo: string;
  anfitrion_nombre: string;
}

export interface GlobalUserItem {
  usuario_id: string;
  nombre: string;
  apellido: string;
  correo: string;
  telefono?: string | null;
  activo: boolean;
  creado_en: string;
  roles: Array<{ rolId: number; codigo: string; descripcion?: string }>;
}

export interface OutboxEventItem {
  event_id: number | string;
  correlation_id: string;
  event_type: string;
  resource_id: string;
  protocolo_origen: string;
  estado_despacho: string;
  intentos: number;
  timestamp: string;
  procesado_en?: string | null;
}

export interface AuditoriaForenseItem {
  auditoria_id: number | string;
  correlation_id?: string | null;
  nombre_tabla: string;
  operacion: string;
  registro_id: string;
  ejecutado_en: string;
}

export interface WebhookSubItem {
  id: number;
  url: string;
  activo: boolean;
  suscriptor_nombre?: string;
  eventos: string[];
}

export interface CiudadCatalogoOpt {
  ciudad_id: number;
  nombre: string;
  provincia?: string;
  latitud?: number | string;
  longitud?: number | string;
}

export interface TipoCatalogoOpt {
  tipo_id: number;
  codigo: string;
  nombre: string;
}

export interface FacilidadCatalogoOpt {
  facilidad_id: number;
  codigo: string;
  nombre: string;
  es_sostenible: boolean;
}

export interface ReglaCatalogoOpt {
  regla_id: number;
  codigo: string;
  descripcion: string;
}

export interface PlanAlimenticioOpt {
  plan_id: number;
  codigo_meal_plan: string;
  nombre: string;
}

export interface CrearAlojamientoPayload {
  ciudadId: number;
  tipoId: number;
  titulo: string;
  descripcion: string;
  direccion: string;
  latitud?: number;
  longitud?: number;
  horaCheckin?: string;
  horaCheckout?: string;
}

export interface ActualizarAlojamientoPayload {
  titulo?: string;
  descripcion?: string;
  direccion?: string;
  ciudadId?: number;
  tipoId?: number;
  latitud?: number;
  longitud?: number;
  precioBaseNoche?: number;
  estadoOperativo?: 'BORRADOR' | 'PUBLICADO' | 'SUSPENDIDO' | 'PAUSADO' | 'INACTIVO' | 'BAJA';
  activo?: boolean;
  horaCheckin?: string;
  horaCheckout?: string;
}

export interface CrearProductoHabitacionPayload {
  productoId: string;
  planId: number;
  nombreProducto: string;
  capacidadAdultos: number;
  capacidadNinos: number;
  cantidadCuartosInventario: number;
  precioBaseNoche: number;
  camas: string;
  activo: boolean;
}

export interface CrearCuentaBancariaPayload {
  banco:
    | 'BANCO_PICHINCHA'
    | 'BANCO_GUAYAQUIL'
    | 'BANCO_PACIFICO'
    | 'PRODUBANCO'
    | 'BANCO_INTERNACIONAL';
  tipoCuenta: 'AHORROS' | 'CORRIENTE';
  numeroCuenta: string;
  nombreTitular: string;
  identificacionTitular: string;
}

export type Json = Record<string, unknown>;

export const esObjeto = (v: unknown): v is Json =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Primer valor no vacío entre `keys`, como texto. Ignora objetos y arrays. */
export function primerTexto(raw: Json, keys: string[]): string | null {
  for (const k of keys) {
    const v = raw[k];
    if (v === null || v === undefined || typeof v === 'object') continue;
    const s = String(v).trim();
    if (s) return s;
  }
  return null;
}

/** Número desde 45, "45.00", "$1,250.50" o {total|amount|adult|value}. null si no se puede. */
export function aNumero(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string') {
    const n = parseFloat(v.replace(/[^0-9.-]/g, ''));
    return Number.isFinite(n) ? n : null;
  }
  if (esObjeto(v)) {
    for (const k of ['total', 'amount', 'adult', 'value', 'precio', 'price']) {
      const n = aNumero(v[k]);
      if (n !== null) return n;
    }
  }
  return null;
}

/** Array de objetos desde `[...]`, `{data: [...]}`, `{items: [...]}` o `{results: [...]}`. */
export function extraerLista(data: unknown): Json[] {
  const lista = esObjeto(data) ? (data.data ?? data.items ?? data.results ?? data.content) : data;
  return Array.isArray(lista) ? lista.filter(esObjeto) : [];
}

/** Normalizador tolerante y polimórfico para ítems del catálogo de Hábitat EC. */
export function normalizarServicioItem(raw: Json): ServicioItem {
  const id =
    primerTexto(raw, [
      'id',
      '_id',
      'alojamientoId',
      'alojamiento_id',
      'auto_id',
      'vehicle_id',
      'atraccion_id',
      'offer_id',
      'offerId',
      'vuelo_id',
    ]) ?? '';

  const precio = aNumero(
    raw.precioBaseNoche ??
      raw.precio_base_noche ??
      raw.precio ??
      raw.price ??
      raw.precio_por_noche ??
      raw.tarifa,
  );

  const fotos = raw.photos ?? raw.fotos ?? raw.imagenes;
  let foto: string | null = null;
  if (Array.isArray(fotos) && fotos.length > 0) {
    const primera: unknown = fotos[0];
    foto = esObjeto(primera)
      ? (primerTexto(primera, ['url', 'url_imagen']) ?? null)
      : typeof primera === 'string'
        ? primera
        : null;
  }
  foto =
    foto ??
    primerTexto(raw, ['portadaUrl', 'portada_url', 'foto_url', 'imagen_url', 'image_url', 'imagen', 'image']);

  const prov = raw.proveedor;
  const proveedor = esObjeto(prov)
    ? primerTexto(prov, ['nombre', 'name'])
    : primerTexto(raw, ['anfitrion_nombre', 'proveedor', 'proveedor_nombre', 'company']);

  const cupos = aNumero(
    raw.totalCuartos ?? raw.total_cuartos ?? raw.cupos_disponibles ?? raw.cupos ?? raw.stock ?? raw.available_spots,
  );
  const calificacion = aNumero(raw.calificacionPromedio ?? raw.calificacion_promedio);
  const resenas = aNumero(raw.totalResenas ?? raw.total_resenas);
  const maxAdultos = aNumero(raw.maxAdultos ?? raw.max_adultos);

  return {
    id,
    nombre:
      primerTexto(raw, ['titulo', 'nombre', 'name', 'title', 'vehiculo', 'modelo']) ??
      'Alojamiento sin nombre',
    precio: precio !== null && precio > 0 ? precio : null,
    imagenUrl: foto && foto.startsWith('http') ? foto : null,
    cuposDisponibles: cupos !== null ? Math.round(cupos) : null,
    proveedor,
    ciudad: primerTexto(raw, ['ciudad', 'city']),
    tipoNombre: primerTexto(raw, ['tipoNombre', 'tipo_nombre', 'tipo_alojamiento', 'tipo']),
    calificacionPromedio: calificacion,
    totalResenas: resenas !== null ? Math.round(resenas) : null,
    maxAdultos: maxAdultos !== null ? Math.round(maxAdultos) : null,
    descripcion: primerTexto(raw, ['descripcion', 'description']),
  };
}

/** Regla de cancelación (>= 24 h por defecto, aunque el backend tiene la última palabra). */
export function puedeCancelar(fechaServicioIso: string, horasMinimas = 24): boolean {
  const fecha = new Date(fechaServicioIso).getTime();
  if (Number.isNaN(fecha)) return false;
  return (fecha - Date.now()) / 3_600_000 >= horasMinimas;
}

/** Calcula noches entre dos fechas ISO (mínimo 1). */
export function calcularNoches(checkIn: Date, checkOut: Date): number {
  const msDia = 86_400_000;
  const d1 = new Date(checkIn.getFullYear(), checkIn.getMonth(), checkIn.getDate()).getTime();
  const d2 = new Date(checkOut.getFullYear(), checkOut.getMonth(), checkOut.getDate()).getTime();
  return Math.max(1, Math.round((d2 - d1) / msDia));
}

export function formatearFechaIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatearPolitica(codigo?: string): string {
  if (!codigo) return 'Estándar';
  switch (codigo.toUpperCase()) {
    case 'FREE_CANCELLATION':
      return 'Cancelación Gratuita';
    case 'MODERATE':
      return 'Moderada (Reembolso 50%)';
    case 'FLEXIBLE':
      return 'Flexible';
    case 'NON_REFUNDABLE':
      return 'No Reembolsable';
    default:
      return codigo.replace(/_/g, ' ');
  }
}
