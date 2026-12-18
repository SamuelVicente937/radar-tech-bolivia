import { describe, expect, it } from 'bun:test';
import { CSV_COLUMNS, CsvImportAdapter, type RawJobInput } from '@radar/scrapers';
import { DEMO_URL_PREFIX, demoJobsCsv, generateDemoJobs } from './demo-jobs';

const REFERENCE_DATE = new Date('2026-12-15T00:00:00Z');

describe('generateDemoJobs', () => {
  it('is deterministic for the same seed and differs for another seed', () => {
    const a = generateDemoJobs({ count: 20, seed: 7, referenceDate: REFERENCE_DATE });
    const b = generateDemoJobs({ count: 20, seed: 7, referenceDate: REFERENCE_DATE });
    const c = generateDemoJobs({ count: 20, seed: 8, referenceDate: REFERENCE_DATE });
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
  });

  it('creates the requested number of jobs with unique demo urls', () => {
    const jobs = generateDemoJobs({ count: 300, seed: 1, referenceDate: REFERENCE_DATE });
    expect(jobs).toHaveLength(300);
    expect(new Set(jobs.map((j) => j.url)).size).toBe(300);
    expect(jobs.every((j) => j.url.startsWith(DEMO_URL_PREFIX))).toBe(true);
  });

  it('fills every column with plausible Bolivian demo data', () => {
    const jobs = generateDemoJobs({ count: 300, seed: 1, referenceDate: REFERENCE_DATE });
    for (const job of jobs) {
      expect(job.title.length).toBeGreaterThan(3);
      expect(job.company.length).toBeGreaterThan(3);
      expect(job.description.length).toBeGreaterThan(200);
      const published = new Date(job.published_at);
      expect(published <= REFERENCE_DATE).toBe(true);
      expect(REFERENCE_DATE.getTime() - published.getTime()).toBeLessThanOrEqual(90 * 86_400_000);
    }
    // Variety, so the dashboard charts have something to show.
    expect(new Set(jobs.map((j) => j.city)).size).toBeGreaterThanOrEqual(5);
    expect(new Set(jobs.map((j) => j.company)).size).toBeGreaterThanOrEqual(25);
    expect(jobs.some((j) => j.city === '')).toBe(true); // remote jobs state no city
  });
});

describe('demoJobsCsv', () => {
  it('produces a file the CSV importer accepts row for row', async () => {
    const jobs = generateDemoJobs({ count: 50, seed: 3, referenceDate: REFERENCE_DATE });
    const csv = demoJobsCsv(jobs);

    expect(csv.split('\n')[0]).toBe(CSV_COLUMNS.join(','));
    const imported: RawJobInput[] = [];
    for await (const job of new CsvImportAdapter({ content: csv }).fetchListings()) {
      imported.push(job);
    }
    expect(imported.map((j) => j.url)).toEqual(jobs.map((j) => j.url));
    expect(imported[0]!.payload).toMatchObject({
      title: jobs[0]!.title,
      description: jobs[0]!.description,
    });
  });
});
