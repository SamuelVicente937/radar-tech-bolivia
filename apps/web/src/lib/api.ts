import {
  ByCityResponse,
  CompaniesResponse,
  HealthResponse,
  JobDetail,
  JobsPage,
  MatchResponse,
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

export const CV_INPUT = {
  PDF: 'pdf',
  TEXT: 'text',
} as const;

export interface PdfCvInput {
  kind: typeof CV_INPUT.PDF;
  file: Blob;
}

export interface TextCvInput {
  kind: typeof CV_INPUT.TEXT;
  text: string;
}

/** A CV for POST /match: a PDF upload or pasted text. */
export type CvInput = PdfCvInput | TextCvInput;

function matchRequestInit(cv: CvInput): RequestInit {
  if (cv.kind === CV_INPUT.PDF) {
    const form = new FormData();
    form.append('file', cv.file);
    return { method: 'POST', body: form };
  }
  return {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text: cv.text }),
  };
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
  async function request<TSchema extends z.ZodType>(
    url: string,
    schema: TSchema,
    init?: RequestInit,
  ): Promise<z.output<TSchema>> {
    const res = await fetchFn(url, init);
    if (!res.ok) throw new ApiError(res.status, await errorMessage(res));
    return schema.parse(await res.json());
  }

  function get<TSchema extends z.ZodType>(
    path: string,
    schema: TSchema,
    params: object = {},
  ): Promise<z.output<TSchema>> {
    const query = toSearchParams(params).toString();
    return request(`${baseUrl}${path}${query ? `?${query}` : ''}`, schema);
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
    match: (cv: CvInput) => request(`${baseUrl}/match`, MatchResponse, matchRequestInit(cv)),
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;

export const api = createApiClient();
