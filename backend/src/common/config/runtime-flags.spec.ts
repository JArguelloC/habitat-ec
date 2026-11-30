import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { DataSource } from 'typeorm';
import { isBackgroundCronsEnabled } from './runtime-flags.js';
import { OutboxRabbitWorkerService } from '../../integracion-auditoria/outbox-rabbit-worker.service.js';
import { OrdenesService } from '../../ordenes/ordenes.service.js';
import type { BookingStockSyncService } from '../../b2b/booking-stock-sync.service.js';

describe('ENABLE_BG_CRONS Runtime Guard (Neon Auto-Suspend)', () => {
  const originalEnv = process.env.ENABLE_BG_CRONS;

  beforeEach(() => {
    delete process.env.ENABLE_BG_CRONS;
  });

  afterEach(() => {
    if (originalEnv === undefined) {
      delete process.env.ENABLE_BG_CRONS;
    } else {
      process.env.ENABLE_BG_CRONS = originalEnv;
    }
  });

  it('desactiva crons por defecto o cuando ENABLE_BG_CRONS=false, y los activa solo con true', () => {
    expect(isBackgroundCronsEnabled()).toBe(false);

    process.env.ENABLE_BG_CRONS = 'false';
    expect(isBackgroundCronsEnabled()).toBe(false);

    process.env.ENABLE_BG_CRONS = 'true';
    expect(isBackgroundCronsEnabled()).toBe(true);

    process.env.ENABLE_BG_CRONS = ' TRUE ';
    expect(isBackgroundCronsEnabled()).toBe(true);
  });

  it('OutboxRabbitWorkerService no consulta la BD en el cron si ENABLE_BG_CRONS != true', async () => {
    const query = vi.fn().mockResolvedValue([]);
    const worker = new OutboxRabbitWorkerService({
      query,
    } as unknown as DataSource);

    await worker.pollAndPublishOutboxEventsCron();
    expect(query).not.toHaveBeenCalled();

    process.env.ENABLE_BG_CRONS = 'true';
    await worker.pollAndPublishOutboxEventsCron();
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('OrdenesService omite el cron cada 2 min pero purga holds bajo demanda con throttle al consultar calendario', async () => {
    const query = vi.fn().mockResolvedValue([]);
    const ordenes = new OrdenesService(
      { query } as unknown as DataSource,
      {} as BookingStockSyncService,
    );

    await ordenes.liberarHoldsExpiradosCron();
    expect(query).not.toHaveBeenCalled();

    await ordenes.obtenerCalendario('PROD-1');
    expect(query).toHaveBeenCalledTimes(2); // 1 purga lazy + 1 SELECT calendario

    await ordenes.obtenerCalendario('PROD-1');
    expect(query).toHaveBeenCalledTimes(3); // throttled: solo SELECT calendario
  });
});
