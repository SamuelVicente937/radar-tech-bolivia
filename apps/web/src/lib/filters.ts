import { MODALITY, SENIORITY, type Modality, type Seniority } from '@radar/shared';
import { z } from 'zod';

/** Global dashboard filters, as they travel in the URL (dates stay `YYYY-MM-DD` strings). */
export interface DashboardFilters {
  city?: string;
  seniority?: Seniority;
  from?: string;
  to?: string;
}

export interface JobsSearch extends DashboardFilters {
  q?: string;
  skill?: string;
  modality?: Modality;
  internship?: boolean;
  page: number;
}

export type SearchValue = string | number | boolean | undefined;

const Text = z.string().trim().min(1).max(100);
const IsoDate = z.iso.date();
const Page = z.coerce.number().int().min(1);

/** Parses one URL value; anything the API would reject becomes `undefined`. */
function read<T>(params: URLSearchParams, key: string, schema: z.ZodType<T>): T | undefined {
  const value = params.get(key);
  if (value === null) return undefined;
  const result = schema.safeParse(value);
  return result.success ? result.data : undefined;
}

function compact<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined)) as T;
}

export function parseDashboardFilters(params: URLSearchParams): DashboardFilters {
  let from = read(params, 'from', IsoDate);
  let to = read(params, 'to', IsoDate);
  if (from && to && from > to) {
    from = undefined;
    to = undefined;
  }
  return compact({
    city: read(params, 'city', Text),
    seniority: read(params, 'seniority', z.enum(SENIORITY)),
    from,
    to,
  });
}

export function parseJobsSearch(params: URLSearchParams): JobsSearch {
  return compact({
    ...parseDashboardFilters(params),
    q: read(params, 'q', Text),
    skill: read(params, 'skill', Text),
    modality: read(params, 'modality', z.enum(MODALITY)),
    internship: read(
      params,
      'internship',
      z.enum(['true', 'false']).transform((value) => value === 'true'),
    ),
    page: read(params, 'page', Page) ?? 1,
  });
}

/** Builds query params, skipping `undefined` and empty strings (but keeping `false`). */
export function toSearchParams(values: object): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values) as Array<[string, SearchValue]>) {
    if (value === undefined || value === '') continue;
    params.set(key, String(value));
  }
  return params;
}
