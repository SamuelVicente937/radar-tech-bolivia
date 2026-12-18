import { describe, expect, it } from 'bun:test';
import { contentHash } from '../core/content-hash';
import type { RawJobInput } from '../types';
import { CsvImportAdapter, formatCsv, parseCsv } from './csv-import';

const NOW = new Date('2026-12-18T12:00:00Z');
const HEADER = 'title,company,city,url,description,published_at';

async function collect(content: string, since?: Date): Promise<RawJobInput[]> {
  const adapter = new CsvImportAdapter({ content, now: () => NOW });
  const out: RawJobInput[] = [];
  for await (const job of adapter.fetchListings({ since })) out.push(job);
  return out;
}

describe('parseCsv', () => {
  it('handles quotes, escaped quotes, commas and newlines inside fields', () => {
    const rows = parseCsv('a,b\r\n"x, y","say ""hi""\nbye"\n');
    expect(rows).toEqual([
      ['a', 'b'],
      ['x, y', 'say "hi"\nbye'],
    ]);
  });

  it('strips a UTF-8 BOM and ignores blank lines', () => {
    expect(parseCsv('﻿a,b\n\n1,2\n\n')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  it('rejects an unterminated quoted field', () => {
    expect(() => parseCsv('a\n"open')).toThrow('Unterminated quoted field');
  });
});

describe('formatCsv', () => {
  it('quotes only the fields that need it and round-trips through parseCsv', () => {
    const rows = [
      ['a', 'b c', 'x, y'],
      ['say "hi"', 'line\nbreak', ''],
    ];
    const text = formatCsv(rows);
    expect(text).toBe('a,b c,"x, y"\n"say ""hi""","line\nbreak",\n');
    expect(parseCsv(text)).toEqual(rows);
  });
});

describe('CsvImportAdapter', () => {
  it('yields one raw job per row with the spec §5.2 columns as payload', async () => {
    const csv = [
      HEADER,
      'Dev React,Acme,La Paz,https://jobs.test/1,"Build UIs, with React",2026-12-01',
      'QA,,,https://jobs.test/2,,',
    ].join('\n');

    const jobs = await collect(csv);

    expect(jobs).toHaveLength(2);
    const [first, second] = jobs;
    expect(first).toEqual({
      source: 'csv',
      externalId: contentHash('https://jobs.test/1').slice(0, 32),
      url: 'https://jobs.test/1',
      payload: {
        title: 'Dev React',
        company: 'Acme',
        city: 'La Paz',
        url: 'https://jobs.test/1',
        description: 'Build UIs, with React',
        published_at: '2026-12-01',
      },
      contentHash: contentHash(first!.payload),
      fetchedAt: NOW,
    });
    expect(second!.payload).toEqual({
      title: 'QA',
      company: null,
      city: null,
      url: 'https://jobs.test/2',
      description: null,
      published_at: null,
    });
  });

  it('accepts the columns in any order and trims values', async () => {
    const csv = 'url,title,published_at,description,city,company\n https://jobs.test/9 , Ops ,,,,';
    const [job] = await collect(csv);
    expect(job!.payload).toMatchObject({ title: 'Ops', url: 'https://jobs.test/9' });
  });

  it('skips rows published before --since and keeps rows without a date', async () => {
    const csv = [
      HEADER,
      'Old,,,https://jobs.test/old,,2026-01-01',
      'New,,,https://jobs.test/new,,2026-12-10',
      'Undated,,,https://jobs.test/undated,,',
    ].join('\n');

    const jobs = await collect(csv, new Date('2026-12-01'));

    expect(jobs.map((j) => j.url)).toEqual(['https://jobs.test/new', 'https://jobs.test/undated']);
  });

  it('rejects a header without the required columns', async () => {
    await expect(collect('title,url\nA,https://jobs.test/a')).rejects.toThrow(
      'CSV header is missing columns: company, city, description, published_at',
    );
  });

  it.each([
    ['empty title', ',,,https://jobs.test/a,,', 'title is required'],
    ['bad url', 'A,,,not-a-url,,', 'url must be an http(s) URL'],
    ['bad date', 'A,,,https://jobs.test/a,,yesterday', 'published_at must be a date'],
    ['wrong column count', 'A,https://jobs.test/a', 'expected 6 columns, got 2'],
  ])('rejects the whole file on %s, before yielding anything', async (_case, row, message) => {
    const csv = [HEADER, 'Ok,,,https://jobs.test/ok,,', row].join('\n');
    await expect(collect(csv)).rejects.toThrow(`line 3: ${message}`);
  });

  it('rejects a url repeated in the file', async () => {
    const csv = [HEADER, 'A,,,https://jobs.test/a,,', 'B,,,https://jobs.test/a,,'].join('\n');
    await expect(collect(csv)).rejects.toThrow('line 3: duplicate url https://jobs.test/a');
  });

  it('rejects a file with no data rows', async () => {
    await expect(collect(`${HEADER}\n`)).rejects.toThrow('CSV has no data rows');
  });
});
