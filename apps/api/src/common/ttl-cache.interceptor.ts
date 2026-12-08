import {
  Inject,
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { of, tap, type Observable } from 'rxjs';

export const TTL_CACHE_OPTIONS = Symbol('TTL_CACHE_OPTIONS');

export interface TtlCacheOptions {
  ttlMs: number;
  /** Upper bound on cached URLs; the oldest entry is evicted first. */
  maxEntries: number;
  now: () => number;
}

/** The part of the HTTP request the cache needs (Express-compatible). */
interface CacheableRequest {
  method: string;
  originalUrl: string;
}

interface CacheEntry {
  expiresAt: number;
  value: unknown;
}

/**
 * In-memory response cache for GET routes, keyed by the full URL (path + query string).
 * Only successful responses are stored; errors always reach the handler again.
 */
@Injectable()
export class TtlCacheInterceptor implements NestInterceptor {
  private readonly entries = new Map<string, CacheEntry>();

  constructor(@Inject(TTL_CACHE_OPTIONS) private readonly options: TtlCacheOptions) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<CacheableRequest>();
    if (request.method !== 'GET') return next.handle();

    const key = request.originalUrl;
    const now = this.options.now();
    const cached = this.entries.get(key);
    if (cached && cached.expiresAt > now) return of(cached.value);

    return next.handle().pipe(tap((value: unknown) => this.store(key, value)));
  }

  private store(key: string, value: unknown): void {
    this.entries.delete(key);
    if (this.entries.size >= this.options.maxEntries) {
      const oldest = this.entries.keys().next();
      if (!oldest.done) this.entries.delete(oldest.value);
    }
    this.entries.set(key, { expiresAt: this.options.now() + this.options.ttlMs, value });
  }
}
