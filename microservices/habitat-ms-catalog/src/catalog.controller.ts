import { Controller, Get, Post, Body, Query } from '@nestjs/common';
import { DataSource } from 'typeorm';

@Controller()
export class CatalogController {
  constructor(private readonly dataSource: DataSource) {}

  @Get('api/v2/alojamientos/health')
  async health() {
    const t0 = Date.now();
    await this.dataSource.query('SELECT 1;');
    return {
      status: 'HEALTHY',
      semaforo: 'GREEN',
      service: 'MS_CATALOG_GRAPHQL_REST',
      version: '2.2.0',
      latency_ms: Math.max(1, Date.now() - t0),
      uptime_seconds: Math.floor(process.uptime()),
      nodo_id: process.env.NODE_ID || 'NODE_ALO_HAB',
      vertical: 'ALOJAMIENTOS',
      timestamp: new Date().toISOString(),
      _links: {
        self: { href: '/api/v2/alojamientos/health', method: 'GET' },
        alojamientos: { href: '/api/v2/alojamientos', method: 'GET' },
        graphql: { href: '/graphql', method: 'POST' },
      },
    };
  }

  @Post('graphql')
  async graphqlResolver(@Body() body: { query?: string; variables?: Record<string, any> }) {
    const queryStr = String(body?.query || '');
    const rows = await this.dataSource.query(
      `SELECT
         a.alojamiento_id AS "alojamientoId",
         a.titulo,
         a.descripcion,
         a.direccion,
         a.estado_operativo AS "estadoOperativo",
         a.activo,
         a.calificacion_promedio AS "calificacionPromedio",
         c.nombre AS ciudad,
         t.nombre AS tipo
       FROM alojamientos a
       JOIN ciudades c ON a.ciudad_id = c.ciudad_id
       JOIN tipos_alojamiento t ON a.tipo_id = t.tipo_id
       WHERE a.activo = TRUE AND a.estado_operativo = 'PUBLICADO' AND a.deleted_at IS NULL
       ORDER BY a.alojamiento_id ASC;`,
    );

    return {
      data: {
        alojamientos: rows,
        queryReceived: queryStr.slice(0, 120),
      },
    };
  }

  @Get('api/v2/alojamientos')
  async listPublished(@Query('ciudad') ciudad?: string) {
    const params: unknown[] = [];
    let filter = '';
    if (ciudad) {
      params.push(`%${ciudad.trim()}%`);
      filter = 'AND c.nombre ILIKE $1';
    }
    const items = await this.dataSource.query(
      `SELECT
         a.alojamiento_id AS "alojamientoId",
         a.titulo,
         c.nombre AS ciudad,
         a.direccion,
         a.estado_operativo,
         a.activo,
         'USD' AS moneda
       FROM alojamientos a
       JOIN ciudades c ON a.ciudad_id = c.ciudad_id
       WHERE a.activo = TRUE AND a.estado_operativo = 'PUBLICADO' AND a.deleted_at IS NULL ${filter}
       ORDER BY a.alojamiento_id ASC;`,
      params,
    );
    const enrichedItems = items.map((item: Record<string, unknown>) => {
      const id = String(item.alojamientoId ?? '');
      return {
        ...item,
        _links: {
          self: { href: `/api/v2/alojamientos/${id}`, method: 'GET' },
          habitaciones: {
            href: `/api/v2/alojamientos/${id}/habitaciones`,
            method: 'GET',
          },
          availability: {
            href: `/api/v2/alojamientos/${id}/availability`,
            method: 'GET',
          },
        },
      };
    });
    return {
      total: enrichedItems.length,
      moneda: 'USD',
      items: enrichedItems,
      _links: {
        self: { href: '/api/v2/alojamientos', method: 'GET' },
        search: { href: '/api/v2/alojamientos/search', method: 'POST' },
        availability: {
          href: '/api/v2/alojamientos/availability',
          method: 'POST',
        },
      },
    };
  }
}

