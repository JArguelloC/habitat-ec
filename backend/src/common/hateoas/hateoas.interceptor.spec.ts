import { describe, it, expect, vi } from 'vitest';
import { of, lastValueFrom } from 'rxjs';
import type { ExecutionContext, CallHandler } from '@nestjs/common';
import { HateoasInterceptor } from './hateoas.interceptor.js';
import {
  applyHateoasToExpressResponse,
  enrichResponseWithHateoas,
} from './hateoas-links.builder.js';

function createHttpMockContext(opts: {
  url: string;
  method?: string;
  statusCode?: number;
  headersSent?: boolean;
}) {
  const headers: Record<string, string> = {};
  const res = {
    statusCode: opts.statusCode ?? 200,
    headersSent: opts.headersSent ?? false,
    setHeader: vi.fn((name: string, value: string) => {
      headers[name] = value;
    }),
  };
  const req = {
    originalUrl: opts.url,
    url: opts.url,
    method: opts.method ?? 'GET',
  };
  const context = {
    getType: () => 'http',
    switchToHttp: () => ({
      getRequest: () => req,
      getResponse: () => res,
    }),
  } as unknown as ExecutionContext;

  return { context, res, headers };
}

describe('HATEOAS Nivel 3 (Builder & Interceptor)', () => {
  it('enriquece un objeto JSON preservando sus propiedades originales y agregando _links', async () => {
    const interceptor = new HateoasInterceptor();
    const { context, headers } = createHttpMockContext({
      url: '/api/v1/alojamientos/7',
      method: 'GET',
    });
    const handler: CallHandler = {
      handle: () =>
        of({
          alojamiento_id: 7,
          titulo: 'Eco-Lodge Mashpi',
          habitaciones: [{ producto_id: 'PROD-7-1', precio_base_noche: 120 }],
        }),
    };

    const output = (await lastValueFrom(
      interceptor.intercept(context, handler),
    )) as Record<string, unknown>;

    expect(output.alojamiento_id).toBe(7);
    expect(output.titulo).toBe('Eco-Lodge Mashpi');
    expect(output._links).toMatchObject({
      self: { href: '/api/v1/alojamientos/7', method: 'GET' },
      cuentas_bancarias: {
        href: '/api/v1/alojamientos/7/cuentas-bancarias',
        method: 'GET',
      },
      resenas: { href: '/api/v1/resenas/alojamiento/7', method: 'GET' },
      crear_preview: { href: '/api/v1/ordenes/preview', method: 'POST' },
    });

    const habs = output.habitaciones as Array<Record<string, unknown>>;
    expect(habs[0]._links).toMatchObject({
      calendario: { href: '/api/v1/ordenes/calendario/PROD-7-1', method: 'GET' },
    });
    expect(headers.Link).toContain('</api/v1/alojamientos/7>; rel="self"');
  });

  it('mantiene arreglos JSON como Array raíz, enriquece cada ítem y emite cabecera RFC 8288 Link', async () => {
    const interceptor = new HateoasInterceptor();
    const { context, headers } = createHttpMockContext({
      url: '/api/v1/alojamientos',
      method: 'GET',
    });
    const handler: CallHandler = {
      handle: () =>
        of([
          { alojamientoId: 1, titulo: 'Lodge A' },
          { alojamientoId: 2, titulo: 'Lodge B' },
        ]),
    };

    const output = await lastValueFrom(interceptor.intercept(context, handler));

    expect(Array.isArray(output)).toBe(true);
    const arr = output as Array<Record<string, unknown>>;
    expect(arr).toHaveLength(2);
    expect(arr[0]._links).toMatchObject({
      self: { href: '/api/v1/alojamientos/1', method: 'GET' },
    });
    expect(arr[1]._links).toMatchObject({
      self: { href: '/api/v1/alojamientos/2', method: 'GET' },
    });
    expect(headers.Link).toContain('</api/v1/alojamientos>; rel="self"');
    expect(headers.Link).toContain(
      '</api/v1/alojamientos/search>; rel="search"',
    );
  });

  it('expone solo transiciones válidas según estado en órdenes v1', () => {
    const confirmed = enrichResponseWithHateoas(
      { orderId: 'ord-1', status: 'CONFIRMADA' },
      '/api/v1/ordenes/mis-reservas',
      'GET',
    ).body as Record<string, Record<string, unknown>>;
    expect(confirmed._links.cancelar).toEqual({
      href: '/api/v1/ordenes/ord-1/cancelar',
      method: 'POST',
    });
    expect(confirmed._links.checkin).toEqual({
      href: '/api/v1/admin/ordenes/ord-1/checkin',
      method: 'POST',
    });
    expect(confirmed._links.checkout).toBeUndefined();

    const checkedIn = enrichResponseWithHateoas(
      { orderId: 'ord-1', status: 'CHECKED_IN' },
      '/api/v1/admin/ordenes/recepcion',
      'GET',
    ).body as Record<string, Record<string, unknown>>;
    expect(checkedIn._links.checkout).toEqual({
      href: '/api/v1/admin/ordenes/ord-1/checkout',
      method: 'POST',
    });
    expect(checkedIn._links.cancelar).toBeUndefined();

    const cancelled = enrichResponseWithHateoas(
      { orderId: 'ord-1', status: 'CANCELADA' },
      '/api/v1/ordenes/mis-reservas',
      'GET',
    ).body as Record<string, Record<string, unknown>>;
    expect(cancelled._links.cancelar).toBeUndefined();
    expect(cancelled._links.checkin).toBeUndefined();
  });

  it('no altera strings planos, rutas GraphQL/SSE ni respuestas HTTP >= 400', async () => {
    const interceptor = new HateoasInterceptor();

    const helloCtx = createHttpMockContext({ url: '/api', method: 'GET' });
    const helloOut = await lastValueFrom(
      interceptor.intercept(helloCtx.context, {
        handle: () => of('Hello World!'),
      }),
    );
    expect(helloOut).toBe('Hello World!');

    const gqlCtx = createHttpMockContext({ url: '/graphql', method: 'POST' });
    const gqlRaw = { data: { alojamientos: [] } };
    const gqlOut = await lastValueFrom(
      interceptor.intercept(gqlCtx.context, { handle: () => of(gqlRaw) }),
    );
    expect(gqlOut).toEqual(gqlRaw);
    expect((gqlOut as Record<string, unknown>)._links).toBeUndefined();

    const errCtx = createHttpMockContext({
      url: '/api/v2/orders/create',
      method: 'POST',
      statusCode: 409,
    });
    const problemJson = { status: 409, code: 'CONFLICT' };
    const errOut = await lastValueFrom(
      interceptor.intercept(errCtx.context, { handle: () => of(problemJson) }),
    );
    expect(errOut).toEqual(problemJson);
  });

  it('enriquece respuestas B2B con @Res() y preserva wrapper items/data/alojamientos', () => {
    const captured: Record<string, string> = {};
    const b2bOrder = applyHateoasToExpressResponse(
      { orderId: 'ORD-B2B-1', status: 'CONFIRMADO', alojamientoId: 18 },
      '/api/v2/orders/create',
      'POST',
      (name, val) => {
        captured[name] = val;
      },
    ) as Record<string, unknown>;

    expect(b2bOrder._links).toMatchObject({
      self: { href: '/api/v2/orders/ORD-B2B-1', method: 'GET' },
      cancel: { href: '/api/v2/orders/ORD-B2B-1/cancel', method: 'POST' },
      checkin: { href: '/api/v2/orders/ORD-B2B-1/checkin', method: 'POST' },
      alojamiento: { href: '/api/v2/alojamientos/18', method: 'GET' },
    });
    expect(captured.Link).toContain('</api/v2/orders/ORD-B2B-1>; rel="self"');

    const sharedItems = [{ alojamientoId: 3, titulo: 'Nube' }];
    const b2bList = enrichResponseWithHateoas(
      {
        total: 1,
        items: sharedItems,
        data: sharedItems,
        alojamientos: sharedItems,
      },
      '/api/v2/alojamientos',
      'GET',
    ).body as Record<string, unknown>;

    const items = b2bList.items as Array<Record<string, unknown>>;
    expect(items[0]._links).toMatchObject({
      self: { href: '/api/v2/alojamientos/3', method: 'GET' },
      habitaciones: {
        href: '/api/v2/alojamientos/3/habitaciones',
        method: 'GET',
      },
    });
    expect(b2bList.data).toBe(b2bList.items);
  });
});
