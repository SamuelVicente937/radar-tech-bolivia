import { SOURCE_NAME } from '@radar/scrapers';
import { htmlToText } from './html-to-text';
import { type JobHints, type JobInput, truncate } from './job-input.types';
import { getOnBoardInput } from './sources/getonbrd.input';

function stringField(payload: Record<string, unknown>, key: string): string | undefined {
  const value = payload[key];
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function dateField(payload: Record<string, unknown>, key: string): Date | undefined {
  const value = stringField(payload, key);
  const date = value ? new Date(value) : undefined;
  return date && !Number.isNaN(date.getTime()) ? date : undefined;
}

/** Fallback for sources without a dedicated mapper (e.g. the CSV columns of spec §5.2). */
function genericInput(payload: unknown): JobInput {
  if (typeof payload !== 'object' || payload === null) {
    return { text: truncate(String(payload)), hints: {} };
  }
  const record = payload as Record<string, unknown>;
  const title = stringField(record, 'title');
  const company = stringField(record, 'company');
  const city = stringField(record, 'city');
  const description = stringField(record, 'description');
  const publishedAt = dateField(record, 'published_at');
  if (!title && !description) return { text: truncate(JSON.stringify(payload)), hints: {} };

  const lines = [
    `Title: ${title ?? 'not stated'}`,
    `Company: ${company ?? 'not stated'}`,
    `Location: ${city ?? 'not stated'}`,
    `Description: ${htmlToText(description).replace(/\n/g, ' ')}`,
  ];
  const hints: JobHints = { title, company };
  if (publishedAt) hints.publishedAt = publishedAt;
  return { text: truncate(lines.join('\n')), hints };
}

export function buildJobInput(source: string, payload: unknown): JobInput {
  switch (source) {
    case SOURCE_NAME.GETONBRD:
      return getOnBoardInput(payload);
    default:
      return genericInput(payload);
  }
}
