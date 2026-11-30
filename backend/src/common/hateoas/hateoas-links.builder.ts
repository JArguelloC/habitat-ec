import type {
  HateoasEnrichmentResult,
  HateoasHttpMethod,
  HateoasLinks,
} from './hateoas.types.js';

type PlainRecord = Record<string, unknown>;

const VALID_METHODS = new Set<HateoasHttpMethod>([
  'GET',
  'POST',
  'PATCH',
  'PUT',
  'DELETE',
]);

export function isPlainRecord(value: unknown): value is PlainRecord {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  if (
    Buffer.isBuffer(value) ||
    value instanceof Date ||
    value instanceof RegExp
  ) {
    return false;
  }
  const proto = Object.getPrototypeOf(value) as object | null;
  return proto === Object.prototype || proto === null;
}

export function normalizeApiPath(rawUrl: string): string {
  const withoutQuery = (rawUrl || '/').split('?')[0] || '/';
  if (
    withoutQuery === '/alojamientos' ||
    withoutQuery.startsWith('/alojamientos/')
  ) {
    return `/api/v2${withoutQuery}`;
  }
  return withoutQuery;
}

export function normalizeMethod(method: string): HateoasHttpMethod {
  const upper = (method || 'GET').toUpperCase() as HateoasHttpMethod;
  return VALID_METHODS.has(upper) ? upper : 'GET';
}

export function formatRfc8288LinkHeader(links: HateoasLinks): string {
  return Object.entries(links)
    .map(([rel, link]) => {
      const titlePart = link.title ? `; title="${link.title}"` : '';
      return `<${link.href}>; rel="${rel}"; method="${link.method}"${titlePart}`;
    })
    .join(', ');
}

function attachLinks<T extends PlainRecord>(
  obj: T,
  links: HateoasLinks,
): T & { _links: HateoasLinks } {
  const existing = isPlainRecord(obj._links)
    ? (obj._links as HateoasLinks)
    : undefined;
  return {
    ...obj,
    _links: existing ? { ...links, ...existing } : links,
  };
}

function readId(
  item: PlainRecord,
  keys: readonly string[],
): string | undefined {
  for (const key of keys) {
    const val = item[key];
    if (typeof val === 'number' && !Number.isNaN(val)) {
      return String(val);
    }
    if (typeof val === 'string' && val.trim().length > 0) {
      return val.trim();
    }
  }
  return undefined;
}

function readUpperStatus(item: PlainRecord): string {
  const raw =
    item.status ??
    item.estado ??
    item.estado_operativo ??
    item.estadoOperativo ??
    '';
  return typeof raw === 'string' ? raw.trim().toUpperCase() : '';
}

function enrichRoomArray(
  rooms: unknown,
  alojamientoId: string | undefined,
  isV2: boolean,
  isAdmin: boolean,
): unknown {
  if (!Array.isArray(rooms)) return rooms;
  return rooms.map((room) => {
    if (!isPlainRecord(room)) return room;
    const prodId = readId(room, ['producto_id', 'productoId', 'id']);
    if (!prodId) return room;

    const links: HateoasLinks = isV2
      ? {
          self: {
            href: alojamientoId
              ? `/api/v2/alojamientos/${alojamientoId}/habitaciones`
              : `/api/v2/alojamientos`,
            method: 'GET',
          },
          ...(alojamientoId
            ? {
                availability: {
                  href: `/api/v2/alojamientos/${alojamientoId}/availability`,
                  method: 'GET',
                },
              }
            : {}),
          crear_orden: {
            href: '/api/v2/orders/create',
            method: 'POST',
          },
        }
      : {
          calendario: {
            href: `/api/v1/ordenes/calendario/${prodId}`,
            method: 'GET',
          },
          crear_preview: {
            href: '/api/v1/ordenes/preview',
            method: 'POST',
          },
          ...(isAdmin && alojamientoId
            ? {
                confirmar_limpieza: {
                  href: `/api/v1/admin/alojamientos/${alojamientoId}/habitaciones/${prodId}/limpieza`,
                  method: 'PATCH',
                },
                cambiar_estado_limpieza: {
                  href: `/api/v1/admin/alojamientos/${alojamientoId}/habitaciones/${prodId}/estado`,
                  method: 'PATCH',
                },
              }
            : {}),
        };

    return attachLinks(room, links);
  });
}

function buildAlojamientoLinks(
  item: PlainRecord,
  isV2: boolean,
  isAdmin: boolean,
): PlainRecord {
  const id = readId(item, ['alojamientoId', 'alojamiento_id', 'id']);
  const estado = readUpperStatus(item);
  let enriched = { ...item };

  if (Array.isArray(enriched.habitaciones)) {
    enriched.habitaciones = enrichRoomArray(
      enriched.habitaciones,
      id,
      isV2,
      isAdmin,
    );
  }
  if (Array.isArray(enriched.productos)) {
    enriched.productos = enrichRoomArray(
      enriched.productos,
      id,
      isV2,
      isAdmin,
    );
  }

  if (!id) {
    return attachLinks(enriched, {
      self: {
        href: isV2
          ? '/api/v2/alojamientos'
          : isAdmin
            ? '/api/v1/admin/alojamientos'
            : '/api/v1/alojamientos',
        method: 'GET',
      },
    });
  }

  if (isV2) {
    return attachLinks(enriched, {
      self: { href: `/api/v2/alojamientos/${id}`, method: 'GET' },
      habitaciones: {
        href: `/api/v2/alojamientos/${id}/habitaciones`,
        method: 'GET',
      },
      availability: {
        href: `/api/v2/alojamientos/${id}/availability`,
        method: 'GET',
      },
      crear_orden: { href: '/api/v2/orders/create', method: 'POST' },
    });
  }

  const publicLinks: HateoasLinks = {
    self: { href: `/api/v1/alojamientos/${id}`, method: 'GET' },
    cuentas_bancarias: {
      href: `/api/v1/alojamientos/${id}/cuentas-bancarias`,
      method: 'GET',
    },
    resenas: {
      href: `/api/v1/resenas/alojamiento/${id}`,
      method: 'GET',
    },
    crear_preview: {
      href: '/api/v1/ordenes/preview',
      method: 'POST',
    },
  };

  if (isAdmin) {
    const adminLinks: HateoasLinks = {
      ...publicLinks,
      self: { href: `/api/v1/alojamientos/${id}`, method: 'GET' },
      coleccion_admin: {
        href: '/api/v1/admin/alojamientos',
        method: 'GET',
      },
      estados_habitaciones: {
        href: `/api/v1/admin/alojamientos/${id}/habitaciones/estados`,
        method: 'GET',
      },
      cuentas_bancarias_admin: {
        href: `/api/v1/admin/alojamientos/${id}/cuentas-bancarias`,
        method: 'GET',
      },
    };
    if (estado !== 'BAJA') {
      adminLinks.editar = {
        href: `/api/v1/admin/alojamientos/${id}`,
        method: 'PATCH',
      };
      adminLinks.agregar_habitacion = {
        href: `/api/v1/admin/alojamientos/${id}/habitaciones`,
        method: 'POST',
      };
      adminLinks.agregar_foto = {
        href: `/api/v1/admin/alojamientos/${id}/fotos`,
        method: 'POST',
      };
      adminLinks.dar_de_baja = {
        href: `/api/v1/admin/alojamientos/${id}/baja`,
        method: 'PATCH',
      };
    }
    return attachLinks(enriched, adminLinks);
  }

  return attachLinks(enriched, publicLinks);
}

function buildOrderLinks(
  item: PlainRecord,
  isV2: boolean,
  isAdmin: boolean,
  path: string,
): PlainRecord {
  const orderId = readId(item, [
    'orderId',
    'order_id',
    'externalOrderId',
    'codigoReserva',
    'locator',
    'id',
  ]);
  const alojamientoId = readId(item, ['alojamientoId', 'alojamiento_id']);
  const status = readUpperStatus(item);

  if (isV2) {
    const baseSelf = orderId
      ? `/api/v2/orders/${orderId}`
      : normalizeApiPath(path);
    const links: HateoasLinks = {
      self: { href: baseSelf, method: 'GET' },
    };

    if (
      orderId &&
      !['CANCELADA', 'CANCELLED', 'CHECKED_IN', 'CHECKED_OUT', 'COMPLETED', 'FINALIZADA'].includes(
        status,
      )
    ) {
      links.cancel = {
        href: `/api/v2/orders/${orderId}/cancel`,
        method: 'POST',
      };
    }
    if (
      orderId &&
      ['CONFIRMADO', 'CONFIRMADA', 'CONFIRMED'].includes(status)
    ) {
      links.checkin = {
        href: `/api/v2/orders/${orderId}/checkin`,
        method: 'POST',
      };
    }
    if (alojamientoId) {
      links.alojamiento = {
        href: `/api/v2/alojamientos/${alojamientoId}`,
        method: 'GET',
      };
    }
    return attachLinks(item, links);
  }

  const links: HateoasLinks = {
    self: {
      href: isAdmin
        ? '/api/v1/admin/ordenes/recepcion'
        : '/api/v1/ordenes/mis-reservas',
      method: 'GET',
    },
    catalogo: { href: '/api/v1/alojamientos', method: 'GET' },
  };

  if (orderId) {
    if (status === 'PENDIENTE_TRANSFERENCIA' || status === 'PENDING') {
      links.aprobar_transferencia = {
        href: `/api/v1/ordenes/${orderId}/aprobar-transferencia`,
        method: 'POST',
      };
      links.rechazar_transferencia = {
        href: `/api/v1/ordenes/${orderId}/rechazar-transferencia`,
        method: 'POST',
      };
      links.cancelar = {
        href: `/api/v1/ordenes/${orderId}/cancelar`,
        method: 'POST',
      };
    } else if (['CONFIRMADA', 'CONFIRMADO', 'CONFIRMED'].includes(status)) {
      links.cancelar = {
        href: `/api/v1/ordenes/${orderId}/cancelar`,
        method: 'POST',
      };
      links.checkin = {
        href: `/api/v1/admin/ordenes/${orderId}/checkin`,
        method: 'POST',
      };
    } else if (status === 'CHECKED_IN') {
      links.checkout = {
        href: `/api/v1/admin/ordenes/${orderId}/checkout`,
        method: 'POST',
      };
    } else if (['CHECKED_OUT', 'FINALIZADA', 'COMPLETED'].includes(status)) {
      links.publicar_resena = {
        href: '/api/v1/resenas',
        method: 'POST',
      };
    }
  }

  if (alojamientoId) {
    links.alojamiento = {
      href: `/api/v1/alojamientos/${alojamientoId}`,
      method: 'GET',
    };
  }

  return attachLinks(item, links);
}

function buildPreviewLinks(item: PlainRecord, isV2: boolean): PlainRecord {
  const alojamientoId = readId(item, ['alojamientoId', 'alojamiento_id']);
  if (isV2) {
    return attachLinks(item, {
      self: { href: '/api/v2/alojamientos/availability', method: 'POST' },
      create_order: { href: '/api/v2/orders/create', method: 'POST' },
      ...(alojamientoId
        ? {
            alojamiento: {
              href: `/api/v2/alojamientos/${alojamientoId}`,
              method: 'GET',
            },
          }
        : {}),
    });
  }

  return attachLinks(item, {
    self: { href: '/api/v1/ordenes/preview', method: 'POST' },
    confirmar: { href: '/api/v1/ordenes/create', method: 'POST' },
    confirmar_con_pago: {
      href: '/api/v1/ordenes/confirmar-con-pago',
      method: 'POST',
    },
  });
}

function buildAuthLinks(item: PlainRecord, path: string): PlainRecord {
  const usuario = isPlainRecord(item.usuario) ? item.usuario : undefined;
  const rawRoles = Array.isArray(usuario?.roles)
    ? usuario.roles
    : Array.isArray(item.roles)
      ? item.roles
      : [];
  const roles = rawRoles.map((r) => String(r).toUpperCase());

  const links: HateoasLinks = {
    self: { href: path, method: 'POST' },
    perfil: { href: '/api/v1/usuarios/perfil', method: 'GET' },
    catalogo: { href: '/api/v1/alojamientos', method: 'GET' },
    mis_reservas: { href: '/api/v1/ordenes/mis-reservas', method: 'GET' },
  };

  if (roles.includes('ADMIN') || roles.includes('SUPERADMIN')) {
    links.admin_alojamientos = {
      href: '/api/v1/admin/alojamientos',
      method: 'GET',
    };
    links.recepcion = {
      href: '/api/v1/admin/ordenes/recepcion',
      method: 'GET',
    };
    links.liquidaciones = {
      href: '/api/v1/pagos/liquidaciones',
      method: 'GET',
    };
  }

  if (roles.includes('SUPERADMIN')) {
    links.usuarios = { href: '/api/v1/usuarios', method: 'GET' };
    links.auditoria_outbox = {
      href: '/api/v1/auditoria/outbox',
      method: 'GET',
    };
    links.auditoria_forense = {
      href: '/api/v1/auditoria/forense',
      method: 'GET',
    };
  }

  return attachLinks(item, links);
}

function buildClienteB2bLinks(item: PlainRecord): PlainRecord {
  const email = typeof item.email === 'string' ? item.email : undefined;
  const identificacion = readId(item, ['identificacion']);
  const query = email
    ? `?email=${encodeURIComponent(email)}`
    : identificacion
      ? `?identificacion=${encodeURIComponent(identificacion)}`
      : '';

  return attachLinks(item, {
    self: { href: `/api/v2/clientes${query}`, method: 'GET' },
    crear_cliente: { href: '/api/v2/clientes', method: 'POST' },
    crear_orden: { href: '/api/v2/orders/create', method: 'POST' },
  });
}

function buildCatalogoItemLinks(
  item: PlainRecord,
  path: string,
): PlainRecord {
  const links: HateoasLinks = {
    self: { href: path, method: 'GET' },
    catalogo_alojamientos: { href: '/api/v1/alojamientos', method: 'GET' },
  };

  if (path.endsWith('/ciudades')) {
    const id = readId(item, ['ciudad_id', 'ciudadId', 'id']);
    if (id) {
      links.eliminar = {
        href: `/api/v1/catalogos/ciudades/${id}`,
        method: 'DELETE',
      };
    }
  } else if (path.endsWith('/tipos-alojamiento')) {
    const id = readId(item, ['tipo_id', 'tipoId', 'id']);
    if (id) {
      links.eliminar = {
        href: `/api/v1/catalogos/tipos-alojamiento/${id}`,
        method: 'DELETE',
      };
    }
  } else if (path.endsWith('/facilidades')) {
    const id = readId(item, ['facilidad_id', 'facilidadId', 'id']);
    if (id) {
      links.eliminar = {
        href: `/api/v1/catalogos/facilidades/${id}`,
        method: 'DELETE',
      };
    }
  } else if (path.endsWith('/reglas-convivencia')) {
    const id = readId(item, ['regla_id', 'reglaId', 'id']);
    if (id) {
      links.eliminar = {
        href: `/api/v1/catalogos/reglas-convivencia/${id}`,
        method: 'DELETE',
      };
    }
  }

  return attachLinks(item, links);
}

function buildUsuarioLinks(item: PlainRecord, path: string): PlainRecord {
  const id = readId(item, ['usuarioId', 'usuario_id', 'id']);
  const links: HateoasLinks = {
    self: {
      href: path.includes('/perfil') ? '/api/v1/usuarios/perfil' : '/api/v1/usuarios',
      method: 'GET',
    },
    actualizar_perfil: { href: '/api/v1/usuarios/perfil', method: 'PATCH' },
  };

  if (id && !path.includes('/perfil')) {
    links.cambiar_estado = {
      href: `/api/v1/usuarios/${id}/estado`,
      method: 'PATCH',
    };
    links.eliminar = {
      href: `/api/v1/usuarios/${id}`,
      method: 'DELETE',
    };
  }
  return attachLinks(item, links);
}

function buildIntegracionItemLinks(
  item: PlainRecord,
  path: string,
): PlainRecord {
  if (path.includes('/webhooks')) {
    return attachLinks(item, {
      self: { href: '/api/v1/webhooks', method: 'GET' },
      suscribir: { href: '/api/v1/webhooks/subscribe', method: 'POST' },
    });
  }
  if (path.includes('/outbox')) {
    const estado = readUpperStatus(item);
    return attachLinks(item, {
      self: { href: '/api/v1/auditoria/outbox', method: 'GET' },
      ...(estado === 'PENDIENTE'
        ? {
            despachar: {
              href: '/api/v1/auditoria/outbox/despachar',
              method: 'POST',
            },
          }
        : {}),
    });
  }
  return attachLinks(item, {
    self: { href: path, method: 'GET' },
  });
}

function buildFinanzasResenaItemLinks(
  item: PlainRecord,
  path: string,
): PlainRecord {
  const alojamientoId = readId(item, ['alojamientoId', 'alojamiento_id']);
  const orderId = readId(item, ['orderId', 'order_id']);
  if (path.includes('/pagos/')) {
    return attachLinks(item, {
      self: { href: path, method: 'GET' },
      liquidaciones: { href: '/api/v1/pagos/liquidaciones', method: 'GET' },
      ...(orderId
        ? {
            mis_reservas: {
              href: '/api/v1/ordenes/mis-reservas',
              method: 'GET',
            },
          }
        : {}),
    });
  }
  return attachLinks(item, {
    self: {
      href: alojamientoId
        ? `/api/v1/resenas/alojamiento/${alojamientoId}`
        : path,
      method: 'GET',
    },
    crear_resena: { href: '/api/v1/resenas', method: 'POST' },
    categorias: { href: '/api/v1/resenas/categorias', method: 'GET' },
  });
}

function buildItemLinksByRoute(
  item: PlainRecord,
  path: string,
  method: HateoasHttpMethod,
): PlainRecord {
  const isV2 = path.startsWith('/api/v2');
  const isAdmin = path.includes('/admin/');

  if (path.includes('/health')) {
    return attachLinks(item, {
      self: { href: path, method: 'GET' },
      alojamientos_v2: { href: '/api/v2/alojamientos', method: 'GET' },
      alojamientos_v1: { href: '/api/v1/alojamientos', method: 'GET' },
      orders_v2: { href: '/api/v2/orders/create', method: 'POST' },
      clientes_v2: { href: '/api/v2/clientes', method: 'GET' },
    });
  }

  if (path.includes('/availability') || path.endsWith('/preview')) {
    return buildPreviewLinks(item, isV2);
  }

  if (
    path.includes('/orders') ||
    path.includes('/ordenes')
  ) {
    if (path.includes('/calendario/')) {
      return attachLinks(item, {
        self: { href: path, method: 'GET' },
        crear_preview: { href: '/api/v1/ordenes/preview', method: 'POST' },
      });
    }
    return buildOrderLinks(item, isV2, isAdmin, path);
  }

  if (path.includes('/alojamientos')) {
    return buildAlojamientoLinks(item, isV2, isAdmin);
  }

  if (path.includes('/auth/')) {
    return buildAuthLinks(item, path);
  }

  if (path.includes('/clientes')) {
    return buildClienteB2bLinks(item);
  }

  if (path.includes('/catalogos')) {
    return buildCatalogoItemLinks(item, path);
  }

  if (path.includes('/usuarios')) {
    return buildUsuarioLinks(item, path);
  }

  if (path.includes('/webhooks') || path.includes('/auditoria')) {
    return buildIntegracionItemLinks(item, path);
  }

  if (path.includes('/pagos') || path.includes('/resenas')) {
    return buildFinanzasResenaItemLinks(item, path);
  }

  return attachLinks(item, {
    self: { href: path, method },
  });
}

function buildCollectionHeaderLinks(
  path: string,
  method: HateoasHttpMethod,
): HateoasLinks {
  const isV2 = path.startsWith('/api/v2');
  const links: HateoasLinks = {
    self: { href: path, method },
  };

  if (path === '/api/v1/alojamientos' || path === '/api/v1/alojamientos/search') {
    links.search = { href: '/api/v1/alojamientos/search', method: 'POST' };
    links.catalog = { href: '/api/v1/alojamientos', method: 'GET' };
    links.preview = { href: '/api/v1/ordenes/preview', method: 'POST' };
  } else if (path === '/api/v1/admin/alojamientos') {
    links.create = { href: '/api/v1/admin/alojamientos', method: 'POST' };
    links.estadisticas = {
      href: '/api/v1/admin/alojamientos/estadisticas',
      method: 'GET',
    };
  } else if (isV2 && path.includes('/alojamientos')) {
    links.search = { href: '/api/v2/alojamientos/search', method: 'POST' };
    links.availability = {
      href: '/api/v2/alojamientos/availability',
      method: 'POST',
    };
    links.create_order = { href: '/api/v2/orders/create', method: 'POST' };
  } else if (path.includes('/ordenes/mis-reservas')) {
    links.catalogo = { href: '/api/v1/alojamientos', method: 'GET' };
    links.preview = { href: '/api/v1/ordenes/preview', method: 'POST' };
  } else if (path.includes('/admin/ordenes/recepcion')) {
    links.admin_alojamientos = {
      href: '/api/v1/admin/alojamientos',
      method: 'GET',
    };
  } else if (path.includes('/webhooks')) {
    links.subscribe = { href: '/api/v1/webhooks/subscribe', method: 'POST' };
  } else if (path.includes('/auditoria/outbox')) {
    links.dispatch = {
      href: '/api/v1/auditoria/outbox/despachar',
      method: 'POST',
    };
  } else if (path.includes('/resenas/')) {
    links.create = { href: '/api/v1/resenas', method: 'POST' };
  }

  return links;
}

export function enrichResponseWithHateoas<T>(
  rawBody: T,
  rawUrl: string,
  rawMethod: string,
): HateoasEnrichmentResult<T> {
  if (rawBody === null || rawBody === undefined) {
    return { body: rawBody };
  }

  const path = normalizeApiPath(rawUrl);
  const method = normalizeMethod(rawMethod);

  if (Array.isArray(rawBody)) {
    const enrichedArray = rawBody.map((entry) =>
      isPlainRecord(entry) ? buildItemLinksByRoute(entry, path, method) : entry,
    );
    const headerLinks = buildCollectionHeaderLinks(path, method);
    return {
      body: enrichedArray as unknown as T,
      headerLinks,
    };
  }

  if (!isPlainRecord(rawBody)) {
    return { body: rawBody };
  }

  let working: PlainRecord = { ...rawBody };

  // Enriquecer colecciones anidadas en wrappers B2B (ej. GET/POST /api/v2/alojamientos { items, data, alojamientos })
  if (Array.isArray(working.items)) {
    const enrichedItems = working.items.map((entry) =>
      isPlainRecord(entry) ? buildItemLinksByRoute(entry, path, method) : entry,
    );
    const hadSharedData = working.data === working.items;
    const hadSharedAlojamientos = working.alojamientos === working.items;
    working.items = enrichedItems;
    if (hadSharedData) {
      working.data = enrichedItems;
    }
    if (hadSharedAlojamientos) {
      working.alojamientos = enrichedItems;
    }
  }

  const enrichedObject = buildItemLinksByRoute(working, path, method);
  const headerLinks = (enrichedObject._links as HateoasLinks | undefined) ?? undefined;

  return {
    body: enrichedObject as T,
    headerLinks,
  };
}

export function applyHateoasToExpressResponse<T>(
  rawBody: T,
  rawUrl: string,
  rawMethod: string,
  setHeader: (name: string, value: string) => void,
): T {
  const { body, headerLinks } = enrichResponseWithHateoas(
    rawBody,
    rawUrl,
    rawMethod,
  );
  if (headerLinks && Object.keys(headerLinks).length > 0) {
    setHeader('Link', formatRfc8288LinkHeader(headerLinks));
  }
  return body;
}

