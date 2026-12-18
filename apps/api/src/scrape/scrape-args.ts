import { parseArgs } from 'node:util';
import { SOURCE_NAME, type SourceName } from '@radar/scrapers';
import { z } from 'zod';
import { fromRepoRoot } from '../common/repo-root';

const ScrapeArgs = z
  .object({
    source: z.enum(SOURCE_NAME, {
      error: `--source is required: one of ${Object.values(SOURCE_NAME).join(', ')}`,
    }),
    maxPages: z.coerce.number().int().positive().optional(),
    since: z.coerce.date().optional(),
    file: z.string().min(1).transform(fromRepoRoot).optional(),
  })
  .superRefine((args, ctx) => {
    if (args.source === SOURCE_NAME.CSV && !args.file) {
      ctx.addIssue({
        code: 'custom',
        path: ['file'],
        message: '--file is required with --source=csv',
      });
    }
    if (args.source !== SOURCE_NAME.CSV && args.file) {
      ctx.addIssue({
        code: 'custom',
        path: ['file'],
        message: '--file is only valid with --source=csv',
      });
    }
  });

export interface ScrapeCliArgs {
  source: SourceName;
  maxPages?: number;
  since?: Date;
  /** Absolute path of the CSV to import (csv source only). */
  file?: string;
}

/**
 * Parses `--source=getonbrd [--max-pages=N] [--since=YYYY-MM-DD]` and
 * `--source=csv --file=path.csv [--since=YYYY-MM-DD]` (relative paths start at the repo root).
 */
export function parseScrapeArgs(argv: string[]): ScrapeCliArgs {
  const { values } = parseArgs({
    args: argv,
    options: {
      source: { type: 'string' },
      'max-pages': { type: 'string' },
      since: { type: 'string' },
      file: { type: 'string' },
    },
    strict: true,
  });
  return ScrapeArgs.parse({
    source: values.source,
    maxPages: values['max-pages'],
    since: values.since,
    file: values.file,
  });
}
