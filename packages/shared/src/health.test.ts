import { describe, expect, it } from 'bun:test';
import { HealthResponse } from './health';

describe('HealthResponse', () => {
  it('accepts a healthy payload', () => {
    const payload: HealthResponse = { status: 'ok', db: 'up', timestamp: new Date().toISOString() };

    expect(HealthResponse.parse(payload)).toEqual(payload);
  });

  it('rejects an unknown status', () => {
    const result = HealthResponse.safeParse({
      status: 'maybe',
      db: 'up',
      timestamp: new Date().toISOString(),
    });

    expect(result.success).toBe(false);
  });
});
