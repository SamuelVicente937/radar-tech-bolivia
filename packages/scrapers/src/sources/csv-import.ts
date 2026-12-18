import { contentHash } from '../core/content-hash';
import {
  type FetchListingsOptions,
  type RawJobInput,
  SOURCE_NAME,
  type SourceAdapter,
} from '../types';

/** Columns of the manual CSV import (spec §5.2). */
export const CSV_COLUMNS = [
  'title',
  'company',
  'city',
  'url',
  'description',
  'published_at',
] as const;

export type CsvColumn = (typeof CSV_COLUMNS)[number];

/** One CSV row as stored in raw_jobs.payload: empty cells become null. */
export type CsvJobPayload = Record<CsvColumn, string | null>;

export interface CsvImportAdapterOptions {
  /** Whole file content; the caller reads the file so the adapter stays free of I/O. */
  content: string;
  now?: () => Date;
}

/** Writes rows as RFC 4180 CSV (LF line endings); quotes a field only when it needs it. */
export function formatCsv(rows: readonly (readonly string[])[]): string {
  const field = (value: string) =>
    /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
  return rows.map((row) => `${row.map(field).join(',')}\n`).join('');
}

/**
 * RFC 4180 parser: quoted fields may hold commas, newlines and doubled quotes.
 * Strips a UTF-8 BOM and drops blank lines.
 */
export function parseCsv(content: string): string[][] {
  const text = content.startsWith('﻿') ? content.slice(1) : content;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let fieldWasQuoted = false;

  const endField = () => {
    row.push(field);
    field = '';
    fieldWasQuoted = false;
  };
  const endRow = () => {
    const isBlank = row.length === 0 && field === '' && !fieldWasQuoted;
    endField();
    if (!isBlank) rows.push(row);
    row = [];
  };

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        field += char;
      }
    } else if (char === '"' && field === '') {
      inQuotes = true;
      fieldWasQuoted = true;
    } else if (char === ',') {
      endField();
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++;
      endRow();
    } else {
      field += char;
    }
  }
  if (inQuotes) throw new Error('Unterminated quoted field');
  if (field !== '' || row.length > 0) endRow();
  return rows;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}([T ][\d:.]+(Z|[+-]\d{2}:?\d{2})?)?$/;

function isHttpUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}

function toPayload(header: string[], cells: string[], line: number): CsvJobPayload {
  if (cells.length !== header.length) {
    throw new Error(`line ${line}: expected ${header.length} columns, got ${cells.length}`);
  }
  const value = (column: CsvColumn): string | null => {
    const cell = cells[header.indexOf(column)]?.trim() ?? '';
    return cell === '' ? null : cell;
  };
  const payload = Object.fromEntries(CSV_COLUMNS.map((c) => [c, value(c)])) as CsvJobPayload;

  if (!payload.title) throw new Error(`line ${line}: title is required`);
  if (!payload.url || !isHttpUrl(payload.url)) {
    throw new Error(`line ${line}: url must be an http(s) URL`);
  }
  const date = payload.published_at;
  if (date !== null && (!ISO_DATE.test(date) || Number.isNaN(Date.parse(date)))) {
    throw new Error(`line ${line}: published_at must be a date (YYYY-MM-DD)`);
  }
  return payload;
}

/** Validates every row up front, so a bad file imports nothing instead of half. */
function parseJobs(content: string): CsvJobPayload[] {
  const [rawHeader, ...rows] = parseCsv(content);
  const header = (rawHeader ?? []).map((h) => h.trim().toLowerCase());
  const missing = CSV_COLUMNS.filter((c) => !header.includes(c));
  if (missing.length > 0) throw new Error(`CSV header is missing columns: ${missing.join(', ')}`);
  if (rows.length === 0) throw new Error('CSV has no data rows');

  const seen = new Set<string>();
  return rows.map((cells, index) => {
    const line = index + 2;
    const payload = toPayload(header, cells, line);
    const url = payload.url as string;
    if (seen.has(url)) throw new Error(`line ${line}: duplicate url ${url}`);
    seen.add(url);
    return payload;
  });
}

/**
 * Manual import for sources that cannot be scraped (spec §2 and §5.2). The url is the
 * identity of a row, so re-importing an edited file updates the same raw job.
 */
export class CsvImportAdapter implements SourceAdapter {
  readonly name = SOURCE_NAME.CSV;
  private readonly content: string;
  private readonly now: () => Date;

  constructor(options: CsvImportAdapterOptions) {
    this.content = options.content;
    this.now = options.now ?? (() => new Date());
  }

  async *fetchListings(opts: FetchListingsOptions = {}): AsyncIterable<RawJobInput> {
    const jobs = parseJobs(this.content);
    const fetchedAt = this.now();
    for (const payload of jobs) {
      const publishedAt = payload.published_at ? new Date(payload.published_at) : null;
      if (opts.since && publishedAt && publishedAt < opts.since) continue;
      const url = payload.url as string;
      yield {
        source: this.name,
        externalId: contentHash(url).slice(0, 32),
        url,
        payload,
        contentHash: contentHash(payload),
        fetchedAt,
      };
    }
  }
}
