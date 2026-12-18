import { parseArgs } from 'node:util';
import { z } from 'zod';
import { fromRepoRoot } from '../common/repo-root';
import { SEED_FILE_PATH, type SeedFile } from './seed-file';

export interface SeedCliArgs {
  /** Absolute path of the seed file. */
  file: string;
  /** Source whose processed jobs `seed:export` writes. */
  source: string;
}

/**
 * `seed [--file=path]` and `seed:export [--source=csv] [--file=path]`. Relative paths start
 * at the repo root. Export defaults to the csv source: Get on Board jobs must not be
 * published as a static seed (docs/adr/0002-getonbrd-source.md).
 */
export function parseSeedArgs(argv: string[]): SeedCliArgs {
  const { values } = parseArgs({
    args: argv,
    options: { file: { type: 'string' }, source: { type: 'string' } },
    strict: true,
  });
  return z
    .object({
      file: z.string().min(1).default(SEED_FILE_PATH).transform(fromRepoRoot),
      source: z.string().min(1).default('csv'),
    })
    .parse(values);
}

/** One job per line: the file stays diffable without a 300k-line embedding dump. */
export function formatSeedFile(file: SeedFile): string {
  const jobs = file.jobs.map((job) => `    ${JSON.stringify(job)}`).join(',\n');
  return `{\n  "version": ${file.version},\n  "generatedAt": ${JSON.stringify(file.generatedAt)},\n  "jobs": [\n${jobs}\n  ]\n}\n`;
}
