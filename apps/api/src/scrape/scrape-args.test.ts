import { describe, expect, it } from 'bun:test';
import { isAbsolute, join } from 'node:path';
import { REPO_ROOT } from '../common/repo-root';
import { parseScrapeArgs } from './scrape-args';

describe('parseScrapeArgs', () => {
  it('keeps the getonbrd options as before', () => {
    expect(parseScrapeArgs(['--source=getonbrd', '--max-pages=2', '--since=2026-12-01'])).toEqual({
      source: 'getonbrd',
      maxPages: 2,
      since: new Date('2026-12-01'),
    });
  });

  it('resolves a relative --file from the repository root', () => {
    const args = parseScrapeArgs(['--source=csv', '--file=data/import/jobs.csv']);
    expect(args).toEqual({ source: 'csv', file: join(REPO_ROOT, 'data/import/jobs.csv') });
    expect(isAbsolute(args.file!)).toBe(true);
  });

  it('requires --file for the csv source', () => {
    expect(() => parseScrapeArgs(['--source=csv'])).toThrow('--file is required with --source=csv');
  });

  it('rejects --file for other sources', () => {
    expect(() => parseScrapeArgs(['--source=getonbrd', '--file=a.csv'])).toThrow(
      '--file is only valid with --source=csv',
    );
  });

  it('no longer offers toptrabajos (dropped, see docs/adr/0006)', () => {
    expect(() => parseScrapeArgs(['--source=toptrabajos'])).toThrow('getonbrd, csv');
  });
});
