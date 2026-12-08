import { HealthResponse } from '@radar/shared';

const DEFAULT_API_URL = 'http://localhost:3000';

export const API_URL: string = import.meta.env.VITE_API_URL ?? DEFAULT_API_URL;

/** Fetches /health. A 503 still carries a valid HealthResponse body, so both are parsed. */
export async function fetchHealth(
  baseUrl: string = API_URL,
  fetchFn: typeof fetch = fetch,
): Promise<HealthResponse> {
  const res = await fetchFn(`${baseUrl}/health`);
  if (!res.ok && res.status !== 503) {
    throw new Error(`Health check failed with HTTP ${res.status}`);
  }
  return HealthResponse.parse(await res.json());
}
