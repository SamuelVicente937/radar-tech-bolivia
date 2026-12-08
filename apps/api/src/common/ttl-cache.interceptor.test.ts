import { describe, expect, it } from 'bun:test';
import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { firstValueFrom, of } from 'rxjs';
import { TtlCacheInterceptor } from './ttl-cache.interceptor';

const TTL_MS = 60_000;

function setup(maxEntries = 10) {
  let clock = 0;
  const interceptor = new TtlCacheInterceptor({ ttlMs: TTL_MS, maxEntries, now: () => clock });
  let calls = 0;

  async function get(url: string, method = 'GET'): Promise<unknown> {
    const context = {
      switchToHttp: () => ({ getRequest: () => ({ method, originalUrl: url }) }),
    } as unknown as ExecutionContext;
    const handler: CallHandler = { handle: () => of({ url, call: ++calls }) };
    return firstValueFrom(interceptor.intercept(context, handler));
  }

  return {
    get,
    advance: (ms: number) => {
      clock += ms;
    },
    calls: () => calls,
  };
}

describe('TtlCacheInterceptor', () => {
  it('serves a repeated GET from cache within the TTL', async () => {
    const cache = setup();

    const first = await cache.get('/stats/overview');
    cache.advance(TTL_MS - 1);
    const second = await cache.get('/stats/overview');

    expect(second).toEqual(first);
    expect(cache.calls()).toBe(1);
  });

  it('calls the handler again once the TTL has expired', async () => {
    const cache = setup();

    await cache.get('/stats/overview');
    cache.advance(TTL_MS);
    const fresh = await cache.get('/stats/overview');

    expect(fresh).toEqual({ url: '/stats/overview', call: 2 });
  });

  it('keys entries by the full URL including the query string', async () => {
    const cache = setup();

    await cache.get('/stats/top-skills?city=La%20Paz');
    await cache.get('/stats/top-skills?city=Santa%20Cruz');

    expect(cache.calls()).toBe(2);
  });

  it('never caches non-GET requests', async () => {
    const cache = setup();

    await cache.get('/match', 'POST');
    await cache.get('/match', 'POST');

    expect(cache.calls()).toBe(2);
  });

  it('evicts the oldest entry when maxEntries is reached', async () => {
    const cache = setup(2);

    await cache.get('/a');
    await cache.get('/b');
    await cache.get('/c');
    await cache.get('/b');
    await cache.get('/a');

    expect(cache.calls()).toBe(4);
  });
});
