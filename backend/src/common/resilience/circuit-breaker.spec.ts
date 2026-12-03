import { describe, it, expect, vi } from 'vitest';
import {
  CircuitBreaker,
  CircuitOpenError,
  RetryableTransientError,
} from './circuit-breaker.js';

describe('CircuitBreaker + Exponential Backoff (Semana 15)', () => {
  it('abre el circuito (OPEN) al alcanzar failureThreshold y falla rápido sin llamar al upstream', async () => {
    const breaker = new CircuitBreaker({
      name: 'BookingTest',
      failureThreshold: 3,
      resetTimeoutMs: 10_000,
      maxRetries: 0,
    });

    const failingOp = vi
      .fn()
      .mockRejectedValue(new RetryableTransientError('HTTP 503', 503));

    await expect(breaker.execute(failingOp)).rejects.toThrow('HTTP 503');
    await expect(breaker.execute(failingOp)).rejects.toThrow('HTTP 503');
    await expect(breaker.execute(failingOp)).rejects.toThrow('HTTP 503');

    expect(breaker.getSnapshot().state).toBe('OPEN');
    expect(failingOp).toHaveBeenCalledTimes(3);

    // En estado OPEN no ejecuta la operación remota (fail-fast)
    await expect(breaker.execute(failingOp)).rejects.toBeInstanceOf(
      CircuitOpenError,
    );
    expect(failingOp).toHaveBeenCalledTimes(3);
  });

  it('transiciona OPEN -> HALF_OPEN -> CLOSED tras resetTimeoutMs cuando la llamada se recupera', async () => {
    vi.useFakeTimers();
    try {
      const breaker = new CircuitBreaker({
        name: 'RecoveryTest',
        failureThreshold: 2,
        resetTimeoutMs: 5_000,
        maxRetries: 0,
      });

      const op = vi
        .fn()
        .mockRejectedValueOnce(new RetryableTransientError('502', 502))
        .mockRejectedValueOnce(new RetryableTransientError('502', 502))
        .mockResolvedValueOnce('OK');

      await expect(breaker.execute(op)).rejects.toThrow('502');
      await expect(breaker.execute(op)).rejects.toThrow('502');
      expect(breaker.getSnapshot().state).toBe('OPEN');

      vi.advanceTimersByTime(5_100);
      expect(breaker.getSnapshot().state).toBe('HALF_OPEN');

      const recovered = await breaker.execute(op);
      expect(recovered).toBe('OK');
      expect(breaker.getSnapshot().state).toBe('CLOSED');
      expect(breaker.getSnapshot().consecutiveFailures).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('reintenta fallos transitorios 5xx con backoff y NO reintenta ni abre el circuito ante errores 4xx de negocio', async () => {
    const breaker = new CircuitBreaker({
      name: 'RetryPolicyTest',
      failureThreshold: 2,
      maxRetries: 2,
      baseDelayMs: 1,
    });

    const transientOp = vi
      .fn()
      .mockRejectedValueOnce(new RetryableTransientError('503', 503))
      .mockResolvedValueOnce('RESPUESTA_OK');

    await expect(breaker.execute(transientOp)).resolves.toBe('RESPUESTA_OK');
    expect(transientOp).toHaveBeenCalledTimes(2);
    expect(breaker.getSnapshot().state).toBe('CLOSED');

    const clientErrorOp = vi
      .fn()
      .mockRejectedValue(new RetryableTransientError('Bad Request', 400));

    await expect(breaker.execute(clientErrorOp)).rejects.toThrow('Bad Request');
    expect(clientErrorOp).toHaveBeenCalledTimes(1);
    expect(breaker.getSnapshot().state).toBe('CLOSED');
  });
});
