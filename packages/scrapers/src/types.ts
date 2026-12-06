export const SOURCE_NAME = {
  GETONBRD: 'getonbrd',
  TOPTRABAJOS: 'toptrabajos',
  CSV: 'csv',
} as const;

export type SourceName = (typeof SOURCE_NAME)[keyof typeof SOURCE_NAME];

export interface FetchListingsOptions {
  since?: Date;
  maxPages?: number;
}

export interface RawJobInput {
  source: string;
  externalId: string;
  url: string;
  /** Raw JSON or HTML exactly as the source returned it. */
  payload: unknown;
  /**
   * Hash of the job's meaningful content. Each adapter decides which fields count, so volatile
   * counters (applications, response time) do not trigger reprocessing.
   */
  contentHash: string;
  fetchedAt: Date;
}

export interface SourceAdapter {
  name: SourceName;
  fetchListings(opts?: FetchListingsOptions): AsyncIterable<RawJobInput>;
}
