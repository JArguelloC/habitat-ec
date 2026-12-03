export type CircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export class CircuitOpenError extends Error {
  constructor(name: string) {
    super(`[CircuitBreaker:${name}] Circuito OPEN: protección activa en Gateway ESB.`);
    this.name = 'CircuitOpenError';
  }
}

export class TransientGatewayError extends Error {
  constructor(
    message: string,
    public readonly statusCode?: number,
  ) {
    super(message);
    this.name = 'TransientGatewayError';
  }
}

export class GatewayCircuitBreaker {
  private state: CircuitState = 'CLOSED';
  private failures = 0;
  private openedAtMs: number | null = null;

  constructor(
    private readonly name: string,
    private readonly failureThreshold = 3,
    private readonly resetTimeoutMs = 25_000,
    private readonly baseDelayMs = 150,
  ) {}

  async execute<T>(op: () => Promise<T>, maxRetries = 0): Promise<T> {
    if (
      this.state === 'OPEN' &&
      this.openedAtMs !== null &&
      Date.now() - this.openedAtMs >= this.resetTimeoutMs
    ) {
      this.state = 'HALF_OPEN';
    }

    if (this.state === 'OPEN') {
      throw new CircuitOpenError(this.name);
    }

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const res = await op();
        this.state = 'CLOSED';
        this.failures = 0;
        this.openedAtMs = null;
        return res;
      } catch (err) {
        const transient =
          err instanceof TransientGatewayError ||
          (err instanceof Error &&
            (err.name === 'TimeoutError' ||
              err.name === 'AbortError' ||
              err.message.toLowerCase().includes('fetch failed')));

        if (attempt < maxRetries && transient) {
          await new Promise((r) => setTimeout(r, this.baseDelayMs * 2 ** attempt));
          continue;
        }
        if (transient) {
          this.failures += 1;
          if (this.state === 'HALF_OPEN' || this.failures >= this.failureThreshold) {
            this.state = 'OPEN';
            this.openedAtMs = Date.now();
          }
        }
        throw err;
      }
    }

    throw new CircuitOpenError(this.name);
  }
}
