import { describe, expect, it } from 'bun:test';
import { join } from 'node:path';
import { REPO_ROOT } from '../common/repo-root';
import { formatSeedFile, parseSeedArgs } from './seed-cli';
import { SEED_FILE_VERSION, SeedFileSchema } from './seed-file';

describe('parseSeedArgs', () => {
  it('defaults to data/seed/jobs.seed.json and the csv source', () => {
    expect(parseSeedArgs([])).toEqual({
      file: join(REPO_ROOT, 'data/seed/jobs.seed.json'),
      source: 'csv',
    });
  });

  it('resolves --file from the repo root and accepts --source', () => {
    expect(parseSeedArgs(['--file=tmp/x.json', '--source=demo'])).toEqual({
      file: join(REPO_ROOT, 'tmp/x.json'),
      source: 'demo',
    });
  });

  it('rejects unknown options', () => {
    expect(() => parseSeedArgs(['--force'])).toThrow();
  });
});

describe('formatSeedFile', () => {
  it('writes one job per line and parses back to the same file', () => {
    const file = {
      version: SEED_FILE_VERSION,
      generatedAt: '2026-12-18T00:00:00.000Z',
      jobs: [{ title: 'A' }, { title: 'B' }],
    } as unknown as Parameters<typeof formatSeedFile>[0];

    const text = formatSeedFile(file);

    expect(text.split('\n')).toHaveLength(9);
    expect(JSON.parse(text)).toEqual(file);
  });

  it('keeps the schema strict about the embedding size', () => {
    const result = SeedFileSchema.safeParse({
      version: 1,
      generatedAt: '2026-12-18T00:00:00.000Z',
      jobs: [{}],
    });
    expect(result.success).toBe(false);
  });
});
