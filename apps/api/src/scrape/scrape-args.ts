import { parseArgs } from 'node:util';
import { SOURCE_NAME, type SourceName } from '@radar/scrapers';
import { z } from 'zod';

const ScrapeArgs = z.object({
  source: z.enum(SOURCE_NAME, {
    error: `--source is required: one of ${Object.values(SOURCE_NAME).join(', ')}`,
  }),
  maxPages: z.coerce.number().int().positive().optional(),
  since: z.coerce.date().optional(),
});

export interface ScrapeCliArgs {
  source: SourceName;
  maxPages?: number;
  since?: Date;
}

/** Parses `--source=getonbrd [--max-pages=N] [--since=YYYY-MM-DD]`. */
export function parseScrapeArgs(argv: string[]): ScrapeCliArgs {
  const { values } = parseArgs({
    args: argv,
    options: {
      source: { type: 'string' },
      'max-pages': { type: 'string' },
      since: { type: 'string' },
    },
    strict: true,
  });
  return ScrapeArgs.parse({
    source: values.source,
    maxPages: values['max-pages'],
    since: values.since,
  });
}
