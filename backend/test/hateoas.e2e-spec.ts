import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, VersioningType } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppController } from '../src/app.controller.js';
import { AppService } from '../src/app.service.js';
import { AlojamientosPublicController } from '../src/alojamientos/alojamientos-public.controller.js';
import { AlojamientosService } from '../src/alojamientos/alojamientos.service.js';
import { CatalogosController } from '../src/catalogos/catalogos.controller.js';
import { CatalogosService } from '../src/catalogos/catalogos.service.js';
import { B2bOrdersController } from '../src/b2b/b2b-orders.controller.js';
import { B2bService } from '../src/b2b/b2b.service.js';
import { B2bAuthGuard } from '../src/b2b/guards/b2b-auth.guard.js';
import { HateoasInterceptor } from '../src/common/hateoas/hateoas.interceptor.js';

describe('HATEOAS HTTP E2E', () => {
  let app: INestApplication<App>;

  const mockAlojamientosService = {
    findAllPublicos: () => [
      { alojamiento_id: 1, titulo: 'Eco-Lodge Mashpi', ciudad: 'Quito' },
    ],
    obtenerDetalleCompleto: (id: number) => ({
      alojamiento_id: id,
      titulo: 'Eco-Lodge Mashpi',
      habitaciones: [{ producto_id: 'HAB-01', precio_base_noche: 95 }],
    }),
  };

  const mockCatalogosService = {
    getCiudades: () => [{ ciudad_id: 10, nombre: 'Mindo' }],
  };

  const mockB2bService = {
    createOrderSagaB2b: async () => ({
      statusCode: 201,
      replayed: false,
      body: {
        orderId: 'ORD-B2B-99',
        alojamientoId: 1,
        status: 'CONFIRMADO',
      },
    }),
    cancelOrderSagaB2b: async () => ({
      statusCode: 409,
      replayed: false,
      problemJson: {
        type: 'https://habitat.ec/errors/invalid-state',
        status: 409,
        code: 'INVALID_STATE_TRANSITION',
      },
    }),
  };

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [
        AppController,
        AlojamientosPublicController,
        CatalogosController,
        B2bOrdersController,
      ],
      providers: [
        AppService,
        { provide: AlojamientosService, useValue: mockAlojamientosService },
        { provide: CatalogosService, useValue: mockCatalogosService },
        { provide: B2bService, useValue: mockB2bService },
      ],
    })
      .overrideGuard(B2bAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api', { exclude: ['graphql'] });
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
    app.useGlobalInterceptors(new HateoasInterceptor());
    await app.init();
  });

  afterEach(async () => {
    if (app) {
      await app.close();
    }
  });

  it('GET /api/v1/alojamientos mantiene Array raíz, agrega _links por ítem y header Link', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/alojamientos')
      .expect(200);

    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body[0]._links.self).toEqual({
      href: '/api/v1/alojamientos/1',
      method: 'GET',
    });
    expect(res.headers.link).toContain('</api/v1/alojamientos>; rel="self"');
  });

  it('GET /api/v1/alojamientos/1 conserva campos del contrato y agrega _links', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/alojamientos/1')
      .expect(200);

    expect(res.body.alojamiento_id).toBe(1);
    expect(res.body.titulo).toBe('Eco-Lodge Mashpi');
    expect(res.body._links.self).toEqual({
      href: '/api/v1/alojamientos/1',
      method: 'GET',
    });
    expect(res.body.habitaciones[0]._links.calendario).toEqual({
      href: '/api/v1/ordenes/calendario/HAB-01',
      method: 'GET',
    });
  });

  it('GET /api/v1/catalogos/ciudades conserva Array raíz y agrega _links', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/catalogos/ciudades')
      .expect(200);

    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body[0]._links.eliminar).toEqual({
      href: '/api/v1/catalogos/ciudades/10',
      method: 'DELETE',
    });
  });

  it('POST /api/v2/orders/create (@Res) incluye _links y header Link; 409 RFC 7807 no se altera', async () => {
    const okRes = await request(app.getHttpServer())
      .post('/api/v2/orders/create')
      .send({})
      .expect(201);

    expect(okRes.body._links.cancel).toEqual({
      href: '/api/v2/orders/ORD-B2B-99/cancel',
      method: 'POST',
    });
    expect(okRes.headers.link).toContain('</api/v2/orders/ORD-B2B-99>; rel="self"');

    const conflictRes = await request(app.getHttpServer())
      .post('/api/v2/orders/ORD-B2B-99/cancel')
      .send({})
      .expect(409);

    expect(conflictRes.headers['content-type']).toContain(
      'application/problem+json',
    );
    const problemBody = JSON.parse(conflictRes.text) as Record<string, unknown>;
    expect(problemBody.code).toBe('INVALID_STATE_TRANSITION');
    expect(problemBody._links).toBeUndefined();
  });
});
