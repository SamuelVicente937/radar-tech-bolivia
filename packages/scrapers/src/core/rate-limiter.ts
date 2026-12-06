import { type Clock, systemClock } from './clock';

export interface RateLimiterOptions {
  /** Base delay between two requests to the same host. */
  delayMs: number;
  /** Random extra delay in [-jitterMs, +jitterMs]. */
  jitterMs?: number;
  clock?: Clock;
  random?: () => number;
}

/** Spaces out requests per host: at most one request every delayMs ± jitterMs. */
export class RateLimiter {
  private readonly nextAllowedAt = new Map<string, number>();
  private readonly delayMs: number;
  private readonly jitterMs: number;
  private readonly clock: Clock;
  private readonly random: () => number;

  constructor(options: RateLimiterOptions) {
    this.delayMs = options.delayMs;
    this.jitterMs = options.jitterMs ?? 0;
    this.clock = options.clock ?? systemClock;
    this.random = options.random ?? Math.random;
  }

  async wait(host: string): Promise<void> {
    const now = this.clock.now();
    const allowedAt = this.nextAllowedAt.get(host) ?? now;
    const startAt = Math.max(now, allowedAt);
    // Reserve the slot before sleeping so concurrent callers queue up behind it.
    this.nextAllowedAt.set(host, startAt + this.nextDelay());
    if (startAt > now) {
      await this.clock.sleep(startAt - now);
    }
  }

  private nextDelay(): number {
    const jitter = (this.random() * 2 - 1) * this.jitterMs;
    return Math.max(0, Math.round(this.delayMs + jitter));
  }
}
