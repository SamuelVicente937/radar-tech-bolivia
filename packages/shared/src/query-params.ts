import { z } from 'zod';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Query-string boolean: only the literal strings "true" and "false" are accepted. */
export const BooleanParam = z.enum(['true', 'false']).transform((value) => value === 'true');

/** Start of a date range: `YYYY-MM-DD`, inclusive, at 00:00 UTC. */
export const FromDateParam = z.iso.date().transform((value) => new Date(`${value}T00:00:00.000Z`));

/**
 * End of a date range: `YYYY-MM-DD`, inclusive for the caller. It is parsed into the
 * exclusive upper bound (the next day at 00:00 UTC) so queries can use `lt`.
 */
export const ToDateParam = z.iso
  .date()
  .transform((value) => new Date(new Date(`${value}T00:00:00.000Z`).getTime() + DAY_MS));

export const OptionalTextParam = z.string().trim().min(1).max(100).optional();

export function limitParam(defaultValue: number, max: number) {
  return z.coerce.number().int().min(1).max(max).default(defaultValue);
}

export interface DateRange {
  from?: Date;
  to?: Date;
}

export function isValidDateRange(range: DateRange): boolean {
  return !range.from || !range.to || range.from < range.to;
}

export const DATE_RANGE_ERROR = { error: '"from" must be on or before "to"', path: ['from'] };
