import { describe, expect, it } from 'bun:test';
import { ApiError, createApiClient, fetchHealth } from './api';

function fakeFetch(status: number, body: unknown, calls: string[] = []): typeof fetch {
  return (async (input: string | URL | Request) => {
    calls.push(String(input));
    return Response.json(body, { status });
  }) as unknown as typeof fetch;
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

const overview = {
  totalJobs: 59,
  totalCompanies: 35,
  remotePercent: 100,
  jobsLastWeek: 3,
  modality: { REMOTE: 59, HYBRID: 0, ONSITE: 0, UNKNOWN: 0 },
};

describe('createApiClient', () => {
  it('sends only the defined filters as query params and parses the response', async () => {
    const calls: string[] = [];
    const api = createApiClient('http://api', fakeFetch(200, overview, calls));

    const result = await api.overview({ city: 'La Paz', seniority: undefined, from: '2026-11-01' });

    expect(result).toEqual(overview);
    expect(calls).toEqual(['http://api/stats/overview?city=La+Paz&from=2026-11-01']);
  });

  it('encodes the job id in detail URLs', async () => {
    const calls: string[] = [];
    const api = createApiClient('http://api', fakeFetch(404, { message: 'nope' }, calls));

    await api.job('a/b').catch(() => undefined);

    expect(calls).toEqual(['http://api/jobs/a%2Fb']);
  });

  it('throws an ApiError carrying the HTTP status', async () => {
    const api = createApiClient('http://api', fakeFetch(404, { message: 'Job "x" not found.' }));

    const error = await api.job('x').catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(404);
  });

  it('rejects a response that does not match the shared contract', async () => {
    const api = createApiClient('http://api', fakeFetch(200, { totalJobs: 'many' }));

    await expect(api.overview({})).rejects.toThrow();
  });
});
