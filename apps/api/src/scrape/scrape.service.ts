import { readFile } from 'node:fs/promises';
import { Injectable, Logger } from '@nestjs/common';
import {
  CsvImportAdapter,
  GetOnBoardAdapter,
  HttpClient,
  RateLimiter,
  SOURCE_NAME,
  type FetchListingsOptions,
  type SourceAdapter,
  type SourceName,
} from '@radar/scrapers';
import { AppConfig } from '../config/app-config';
import { type IngestOutcome, IngestionService } from '../ingestion/ingestion.service';

export type ScrapeSummary = Record<IngestOutcome, number> & {
  source: SourceName;
  total: number;
  durationMs: number;
};

const JITTER_MS = 500;

@Injectable()
export class ScrapeService {
  private readonly logger = new Logger(ScrapeService.name);

  constructor(
    private readonly config: AppConfig,
    private readonly ingestion: IngestionService,
  ) {}

  /** `file` is the CSV to import, required by the csv source. */
  async run(
    source: SourceName,
    opts: FetchListingsOptions = {},
    file?: string,
  ): Promise<ScrapeSummary> {
    return this.runWith(await this.createAdapter(source, file), opts);
  }

  /** Runs any adapter through the ingestion pipeline. Exposed so tests can inject a fake source. */
  async runWith(adapter: SourceAdapter, opts: FetchListingsOptions = {}): Promise<ScrapeSummary> {
    const startedAt = performance.now();
    const summary: ScrapeSummary = {
      source: adapter.name,
      total: 0,
      created: 0,
      updated: 0,
      unchanged: 0,
      durationMs: 0,
    };

    for await (const listing of adapter.fetchListings(opts)) {
      const { outcome } = await this.ingestion.ingest(listing);
      summary[outcome] += 1;
      summary.total += 1;
    }

    summary.durationMs = Math.round(performance.now() - startedAt);
    this.logger.log(summary);
    return summary;
  }

  private async createAdapter(source: SourceName, file?: string): Promise<SourceAdapter> {
    if (source === SOURCE_NAME.CSV) {
      if (!file) throw new Error('The csv source needs a file to import.');
      return new CsvImportAdapter({ content: await readFile(file, 'utf8') });
    }
    const http = new HttpClient({
      userAgent: this.config.scraperUserAgent,
      rateLimiter: new RateLimiter({ delayMs: this.config.scraperDelayMs, jitterMs: JITTER_MS }),
    });
    return new GetOnBoardAdapter({ http });
  }
}
