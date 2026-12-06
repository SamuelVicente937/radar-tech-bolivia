import { z } from 'zod';
import { contentHash } from '../core/content-hash';
import type { HttpClient } from '../core/http-client';
import {
  type FetchListingsOptions,
  type RawJobInput,
  SOURCE_NAME,
  type SourceAdapter,
} from '../types';

export const GETONBRD_BASE_URL = 'https://www.getonbrd.com';
export const GETONBRD_PER_PAGE = 100;

/**
 * Only the fields the adapter relies on are validated; the full job object is stored raw.
 * country_code must be ISO 3166-1 alpha-2 (the API answers 422 to "BOL").
 */
const SearchJobsResponse = z.object({
  data: z.array(
    z.looseObject({
      id: z.string().min(1),
      attributes: z.looseObject({
        published_at: z.number().nullish(),
      }),
      links: z.looseObject({ public_url: z.url() }),
    }),
  ),
  meta: z.looseObject({ page: z.number(), total_pages: z.number() }),
});

type SearchJob = z.infer<typeof SearchJobsResponse>['data'][number];

/** Counters that change daily without the offer itself changing. */
const VOLATILE_ATTRIBUTES = ['applications_count', 'response_time_in_days', 'company'] as const;

export interface GetOnBoardAdapterOptions {
  http: HttpClient;
  baseUrl?: string;
  countryCode?: string;
  now?: () => Date;
}

export class GetOnBoardAdapter implements SourceAdapter {
  readonly name = SOURCE_NAME.GETONBRD;
  private readonly http: HttpClient;
  private readonly baseUrl: string;
  private readonly countryCode: string;
  private readonly now: () => Date;

  constructor(options: GetOnBoardAdapterOptions) {
    this.http = options.http;
    this.baseUrl = options.baseUrl ?? GETONBRD_BASE_URL;
    this.countryCode = options.countryCode ?? 'BO';
    this.now = options.now ?? (() => new Date());
  }

  async *fetchListings(opts: FetchListingsOptions = {}): AsyncIterable<RawJobInput> {
    const maxPages = opts.maxPages ?? Number.POSITIVE_INFINITY;
    let totalPages = 1;
    for (let page = 1; page <= totalPages && page <= maxPages; page++) {
      const body = SearchJobsResponse.parse(await this.http.getJson(this.searchUrl(page)));
      totalPages = body.meta.total_pages;
      const fetchedAt = this.now();
      for (const job of body.data) {
        if (opts.since && !isPublishedSince(job, opts.since)) continue;
        yield {
          source: this.name,
          externalId: job.id,
          url: job.links.public_url,
          payload: job,
          contentHash: contentHash(stableContent(job)),
          fetchedAt,
        };
      }
    }
  }

  private searchUrl(page: number): string {
    const url = new URL('/api/v0/search/jobs', this.baseUrl);
    url.searchParams.set('country_code', this.countryCode);
    url.searchParams.set('per_page', String(GETONBRD_PER_PAGE));
    url.searchParams.set('page', String(page));
    url.searchParams.set('expand', '["company"]');
    return url.toString();
  }
}

function isPublishedSince(job: SearchJob, since: Date): boolean {
  const publishedAt = job.attributes.published_at;
  return publishedAt == null || publishedAt * 1000 >= since.getTime();
}

function stableContent(job: SearchJob): unknown {
  const attributes: Record<string, unknown> = { ...job.attributes };
  for (const key of VOLATILE_ATTRIBUTES) delete attributes[key];
  return { id: job.id, attributes };
}
