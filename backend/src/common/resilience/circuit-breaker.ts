export type CircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export interface CircuitBreakerOptions {
  name: string;
  failureThreshold?: number;
  resetTimeoutMs?: number;
  maxRetries?: number;
  baseDelayMs?: number;
}

export interface CircuitBreakerSnapshot {
  name: string;
  state: CircuitState;
  consecutiveFailures: number;
  failureThreshold: number;
  openedAt: string | null;
}

export class CircuitOpenError extends Error {
  constructor(circuitName: string) {
    super(
      `[CircuitBreaker:${circuitName}] Circuito OPEN: llamada omitida para evitar fallo en cascada.`,
    );
    this.name = 'CircuitOpenError';
  }
}

export class RetryableTransientError extends Error {
  constructor(
    message: string,
    public readonly statusCode?: number,
  ) {
    super(message);
    this.name = 'RetryableTransientError';
  }
}

/**
 * Patrón Circuit Breaker + Reintentos con Exponential Backoff y Jitter (Semana 15).
 * Protege llamadas HTTP salientes hacia sistemas externos o microservicios aguas abajo.
 */
export class CircuitBreaker {
  private readonly name: string;
  private readonly failureThreshold: number;
  private readonly resetTimeoutMs: number;
  private readonly maxRetries: number;
  private readonly baseDelayMs: number;

  private state: CircuitState = 'CLOSED';
  private consecutiveFailures = 0;
  private openedAtMs: number | null = null;

  constructor(options: CircuitBreakerOptions) {
    this.name = options.name;
    this.failureThreshold = options.failureThreshold ?? 3;
    this.resetTimeoutMs = options.resetTimeoutMs ?? 30_000;
    this.maxRetries = options.maxRetries ?? 2;
    this.baseDelayMs = options.baseDelayMs ?? 200;
  }

  getSnapshot(): CircuitBreakerSnapshot {
    this.refreshOpenTimeout();
    return {
      name: this.name,
      state: this.state,
      consecutiveFailures: this.consecutiveFailures,
      failureThreshold: this.failureThreshold,
      openedAt: this.openedAtMs ? new Date(this.openedAtMs).toISOString() : null,
    };
  }

  async execute<T>(
    operation: () => Promise<T>,
    options?: {
      maxRetries?: number;
      shouldRetry?: (err: unknown) => boolean;
    },
  ): Promise<T> {
    this.refreshOpenTimeout();

    if (this.state === 'OPEN') {
      throw new CircuitOpenError(this.name);
    }

    const retries = options?.maxRetries ?? this.maxRetries;
    const isRetryable = options?.shouldRetry ?? isDefaultTransientError;

    let lastError: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const result = await operation();
        this.recordSuccess();
        return result;
      } catch (err) {
        lastError = err;
        const canRetry = attempt < retries && isRetryable(err);
        if (canRetry) {
          const jitter = Math.floor(Math.random() * 50);
          const delayMs = this.baseDelayMs * 2 ** attempt + jitter;
          await sleep(delayMs);
          continue;
        }
        if (isRetryable(err)) {
          this.recordFailure();
        }
        throw err;
      }
    }

    this.recordFailure();
    throw lastError;
  }

  private refreshOpenTimeout(): void {
    if (
      this.state === 'OPEN' &&
      this.openedAtMs !== null &&
      Date.now() - this.openedAtMs >= this.resetTimeoutMs
    ) {
      this.state = 'HALF_OPEN';
    }
  }

  private recordSuccess(): void {
    this.state = 'CLOSED';
    this.consecutiveFailures = 0;
    this.openedAtMs = null;
  }

  private recordFailure(): void {
    this.consecutiveFailures += 1;
    if (
      this.state === 'HALF_OPEN' ||
      this.consecutiveFailures >= this.failureThreshold
    ) {
      this.state = 'OPEN';
      this.openedAtMs = Date.now();
    }
  }
}

export function isDefaultTransientError(err: unknown): boolean {
  if (err instanceof CircuitOpenError) {
    return false;
  }
  if (err instanceof RetryableTransientError) {
    return (
      err.statusCode === undefined ||
      err.statusCode >= 500 ||
      err.statusCode === 429
    );
  }
  if (err instanceof Error) {
    const msg = err.message.toLowerCase();
    return (
      err.name === 'TimeoutError' ||
      err.name === 'AbortError' ||
      err.name === 'TypeError' ||
      msg.includes('timeout') ||
      msg.includes('aborted') ||
      msg.includes('fetch failed') ||
      msg.includes('econnrefused') ||
      msg.includes('enotfound') ||
      msg.includes('network')
    );
  }
  return false;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
