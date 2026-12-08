import { describe, expect, it } from 'bun:test';
import { fetchHealth } from './api';

function fakeFetch(status: number, body: unknown): typeof fetch {
  return (async () => Response.json(body, { status })) as unknown as typeof fetch;
}

const timestamp = new Date().toISOString();

describe('fetchHealth', () => {
  it('returns the parsed body when the API is healthy', async () => {
    const health = await fetchHealth(
      'http://api',
      fakeFetch(200, { status: 'ok', db: 'up', timestamp }),
    );

    expect(health).toEqual({ status: 'ok', db: 'up', timestamp });
  });

  it('returns the degraded body on 503', async () => {
    const health = await fetchHealth(
      'http://api',
      fakeFetch(503, { status: 'error', db: 'down', timestamp }),
    );

    expect(health.db).toBe('down');
  });

  it('throws on other HTTP errors', async () => {
    await expect(fetchHealth('http://api', fakeFetch(500, {}))).rejects.toThrow('HTTP 500');
  });
});
