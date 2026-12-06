import { describe, expect, it } from 'bun:test';
import { FakeClock } from './fake-clock.test-helper';
import { HttpClient, HttpError } from './http-client';
import { RateLimiter } from './rate-limiter';

interface FakeCall {
  url: string;
  userAgent: string | null;
}

function scriptedFetch(responses: Array<Response | Error>, calls: FakeCall[]): typeof fetch {
  return (async (input: string | URL | Request, init?: RequestInit) => {
    calls.push({
      url: String(input),
      userAgent: new Headers(init?.headers).get('User-Agent'),
    });
    const next = responses.shift();
    if (!next) throw new Error('No scripted response left');
    if (next instanceof Error) throw next;
    return next;
  }) as typeof fetch;
}

function createClient(responses: Array<Response | Error>, calls: FakeCall[], clock: FakeClock) {
  return new HttpClient({
    userAgent: 'RadarTechBolivia/test',
    rateLimiter: new RateLimiter({ delayMs: 0, clock }),
    fetchFn: scriptedFetch(responses, calls),
    retryBaseDelayMs: 100,
    maxRetries: 2,
    clock,
  });
}

describe('HttpClient.getJson', () => {
  it('sends the identifiable User-Agent and returns parsed JSON', async () => {
    const calls: FakeCall[] = [];
    const client = createClient([Response.json({ ok: true })], calls, new FakeClock());

    expect(await client.getJson('https://api.test/jobs')).toEqual({ ok: true });
    expect(calls).toEqual([{ url: 'https://api.test/jobs', userAgent: 'RadarTechBolivia/test' }]);
  });

  it('retries 429 honoring Retry-After, then succeeds', async () => {
    const calls: FakeCall[] = [];
    const clock = new FakeClock();
    const client = createClient(
      [
        new Response(null, { status: 429, headers: { 'Retry-After': '7' } }),
        Response.json({ ok: true }),
      ],
      calls,
      clock,
    );

    expect(await client.getJson('https://api.test/jobs')).toEqual({ ok: true });
    expect(calls).toHaveLength(2);
    expect(clock.sleeps).toContain(7000);
  });

  it('retries 5xx and network errors with exponential backoff', async () => {
    const calls: FakeCall[] = [];
    const clock = new FakeClock();
    const client = createClient(
      [new Response(null, { status: 503 }), new TypeError('socket hang up'), Response.json([])],
      calls,
      clock,
    );

    expect(await client.getJson('https://api.test/jobs')).toEqual([]);
    expect(clock.sleeps).toEqual([100, 200]);
  });

  it('gives up after maxRetries with an HttpError', async () => {
    const calls: FakeCall[] = [];
    const client = createClient(
      [503, 503, 503].map((status) => new Response(null, { status })),
      calls,
      new FakeClock(),
    );

    const error = await client.getJson('https://api.test/jobs').catch((e: unknown) => e);

    expect(error).toBeInstanceOf(HttpError);
    expect((error as HttpError).status).toBe(503);
    expect(calls).toHaveLength(3);
  });

  it('does not retry client errors like 422', async () => {
    const calls: FakeCall[] = [];
    const client = createClient([new Response(null, { status: 422 })], calls, new FakeClock());

    await expect(client.getJson('https://api.test/jobs')).rejects.toBeInstanceOf(HttpError);
    expect(calls).toHaveLength(1);
  });
});
