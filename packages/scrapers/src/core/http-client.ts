import { type Clock, systemClock } from './clock';
import type { RateLimiter } from './rate-limiter';

export interface HttpClientOptions {
  userAgent: string;
  rateLimiter: RateLimiter;
  timeoutMs?: number;
  /** Retries after a 429 or 5xx response, or a network error. */
  maxRetries?: number;
  retryBaseDelayMs?: number;
  fetchFn?: typeof fetch;
  clock?: Clock;
}

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly url: string,
  ) {
    super(`HTTP ${status} for ${url}`);
    this.name = 'HttpError';
  }
}

const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);

/** Polite HTTP client: identifiable User-Agent, per-host rate limit, timeout and bounded retries. */
export class HttpClient {
  private readonly options: Required<Omit<HttpClientOptions, 'clock' | 'fetchFn'>>;
  private readonly fetchFn: typeof fetch;
  private readonly clock: Clock;

  constructor(options: HttpClientOptions) {
    this.options = {
      userAgent: options.userAgent,
      rateLimiter: options.rateLimiter,
      timeoutMs: options.timeoutMs ?? 20_000,
      maxRetries: options.maxRetries ?? 3,
      retryBaseDelayMs: options.retryBaseDelayMs ?? 5_000,
    };
    this.fetchFn = options.fetchFn ?? fetch;
    this.clock = options.clock ?? systemClock;
  }

  async getJson(url: string): Promise<unknown> {
    const host = new URL(url).host;
    for (let attempt = 0; ; attempt++) {
      await this.options.rateLimiter.wait(host);
      let res: Response;
      try {
        res = await this.fetchFn(url, {
          headers: { 'User-Agent': this.options.userAgent, Accept: 'application/json' },
          signal: AbortSignal.timeout(this.options.timeoutMs),
        });
      } catch (error) {
        if (attempt >= this.options.maxRetries) throw error;
        await this.backoff(attempt, null);
        continue;
      }

      if (res.ok) return res.json();
      if (!RETRYABLE_STATUS.has(res.status) || attempt >= this.options.maxRetries) {
        throw new HttpError(res.status, url);
      }
      await this.backoff(attempt, res.headers.get('Retry-After'));
    }
  }

  private async backoff(attempt: number, retryAfter: string | null): Promise<void> {
    const retryAfterSeconds = retryAfter ? Number(retryAfter) : Number.NaN;
    const delay = Number.isFinite(retryAfterSeconds)
      ? retryAfterSeconds * 1000
      : this.options.retryBaseDelayMs * 2 ** attempt;
    await this.clock.sleep(delay);
  }
}
