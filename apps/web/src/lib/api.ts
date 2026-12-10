import {
  ByCityResponse,
  CompaniesResponse,
  HealthResponse,
  JobDetail,
  JobsPage,
  SimilarJobsResponse,
  StatsOverview,
  TopSkillsResponse,
  TrendsResponse,
  type Seniority,
} from '@radar/shared';
import type { z } from 'zod';
import { toSearchParams, type DashboardFilters, type JobsSearch } from './filters';

const DEFAULT_API_URL = 'http://localhost:3000';

export const API_URL: string = import.meta.env.VITE_API_URL ?? DEFAULT_API_URL;

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface TrendsFilters {
  city?: string;
  seniority?: Seniority;
}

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

async function errorMessage(res: Response): Promise<string> {
  try {
    const body: unknown = await res.json();
    if (typeof body === 'object' && body !== null && 'message' in body) {
      return String(body.message);
    }
  } catch {
    // Not JSON: fall back to the status line.
  }
  return `HTTP ${res.status}`;
}

/** API client whose every response is validated with the shared Zod contracts. */
export function createApiClient(baseUrl: string = API_URL, fetchFn: typeof fetch = fetch) {
  async function get<TSchema extends z.ZodType>(
    path: string,
    schema: TSchema,
    params: object = {},
  ): Promise<z.output<TSchema>> {
    const query = toSearchParams(params).toString();
    const res = await fetchFn(`${baseUrl}${path}${query ? `?${query}` : ''}`);
    if (!res.ok) throw new ApiError(res.status, await errorMessage(res));
    return schema.parse(await res.json());
  }

  return {
    overview: (filters: DashboardFilters) => get('/stats/overview', StatsOverview, filters),
    topSkills: (filters: DashboardFilters, limit = 10) =>
      get('/stats/top-skills', TopSkillsResponse, { ...filters, limit }),
    trends: (filters: TrendsFilters) => get('/stats/trends', TrendsResponse, filters),
    byCity: (filters: DashboardFilters) => get('/stats/by-city', ByCityResponse, filters),
    companies: (filters: DashboardFilters, limit = 8) =>
      get('/stats/companies', CompaniesResponse, { ...filters, limit }),
    jobs: (search: JobsSearch) => get('/jobs', JobsPage, search),
    job: (id: string) => get(`/jobs/${encodeURIComponent(id)}`, JobDetail),
    similar: (id: string) => get(`/jobs/${encodeURIComponent(id)}/similar`, SimilarJobsResponse),
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;

export const api = createApiClient();
