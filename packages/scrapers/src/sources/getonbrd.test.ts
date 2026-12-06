import { describe, expect, it } from 'bun:test';
import { contentHash } from '../core/content-hash';
import { FakeClock } from '../core/fake-clock.test-helper';
import { HttpClient } from '../core/http-client';
import { RateLimiter } from '../core/rate-limiter';
import type { RawJobInput } from '../types';
import { GetOnBoardAdapter } from './getonbrd';

const NOW = new Date('2026-12-06T12:00:00Z');

function job(id: string, publishedAt: number, extra: Record<string, unknown> = {}) {
  return {
    id,
    type: 'job',
    attributes: { title: `Job ${id}`, published_at: publishedAt, applications_count: 3, ...extra },
    links: { public_url: `https://www.getonbrd.com/jobs/${id}` },
  };
}

function pagedFetch(pages: unknown[][], requested: URL[]): typeof fetch {
  return (async (input: string | URL | Request) => {
    const url = new URL(String(input));
    requested.push(url);
    const page = Number(url.searchParams.get('page'));
    return Response.json({
      data: pages[page - 1] ?? [],
      meta: { page, per_page: 100, total_pages: pages.length },
    });
  }) as typeof fetch;
}

function createAdapter(fetchFn: typeof fetch) {
  const clock = new FakeClock();
  const http = new HttpClient({
    userAgent: 'RadarTechBolivia/test',
    rateLimiter: new RateLimiter({ delayMs: 0, clock }),
    fetchFn,
    clock,
  });
  return new GetOnBoardAdapter({ http, baseUrl: 'https://gob.test', now: () => NOW });
}

async function collect(iterable: AsyncIterable<RawJobInput>): Promise<RawJobInput[]> {
  const items: RawJobInput[] = [];
  for await (const item of iterable) items.push(item);
  return items;
}

describe('GetOnBoardAdapter', () => {
  it('walks every page and maps jobs to RawJobInput', async () => {
    const requested: URL[] = [];
    const adapter = createAdapter(
      pagedFetch([[job('a', 1), job('b', 2)], [job('c', 3)]], requested),
    );

    const items = await collect(adapter.fetchListings());

    expect(items.map((i) => i.externalId)).toEqual(['a', 'b', 'c']);
    expect(items[0]).toMatchObject({
      source: 'getonbrd',
      url: 'https://www.getonbrd.com/jobs/a',
      fetchedAt: NOW,
      payload: job('a', 1),
    });
    expect(requested.map((u) => u.searchParams.get('page'))).toEqual(['1', '2']);
  });

  it('queries Bolivia with an alpha-2 country code and expands the company', async () => {
    const requested: URL[] = [];
    const adapter = createAdapter(pagedFetch([[job('a', 1)]], requested));

    await collect(adapter.fetchListings());

    const params = requested[0]?.searchParams;
    expect(requested[0]?.pathname).toBe('/api/v0/search/jobs');
    expect(params?.get('country_code')).toBe('BO');
    expect(params?.get('per_page')).toBe('100');
    expect(params?.get('expand')).toBe('["company"]');
  });

  it('stops at maxPages', async () => {
    const requested: URL[] = [];
    const adapter = createAdapter(pagedFetch([[job('a', 1)], [job('b', 2)]], requested));

    const items = await collect(adapter.fetchListings({ maxPages: 1 }));

    expect(items.map((i) => i.externalId)).toEqual(['a']);
    expect(requested).toHaveLength(1);
  });

  it('skips jobs published before since', async () => {
    const since = new Date('2026-12-01T00:00:00Z');
    const old = since.getTime() / 1000 - 60;
    const recent = since.getTime() / 1000 + 60;
    const adapter = createAdapter(pagedFetch([[job('old', old), job('new', recent)]], []));

    const items = await collect(adapter.fetchListings({ since }));

    expect(items.map((i) => i.externalId)).toEqual(['new']);
  });

  it('keeps the content hash stable when only volatile counters change', async () => {
    const first = createAdapter(pagedFetch([[job('a', 1, { applications_count: 3 })]], []));
    const second = createAdapter(pagedFetch([[job('a', 1, { applications_count: 40 })]], []));
    const edited = createAdapter(pagedFetch([[job('a', 1, { title: 'Edited title' })]], []));

    const [a] = await collect(first.fetchListings());
    const [b] = await collect(second.fetchListings());
    const [c] = await collect(edited.fetchListings());

    expect(a?.contentHash).toBe(b?.contentHash ?? '');
    expect(a?.contentHash).not.toBe(c?.contentHash ?? '');
    expect(a?.contentHash).not.toBe(contentHash(job('a', 1)));
  });

  it('rejects a response that does not match the expected shape', async () => {
    const badFetch = (async () => Response.json({ items: [] })) as unknown as typeof fetch;
    const adapter = createAdapter(badFetch);

    await expect(collect(adapter.fetchListings())).rejects.toThrow();
  });
});
