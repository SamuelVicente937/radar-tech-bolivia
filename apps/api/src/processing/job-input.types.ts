import type { ExtractedSalary, Modality, Seniority } from '@radar/shared';

/** ~4000 tokens (spec §7.3). */
export const MAX_POSTING_CHARS = 16_000;

/** Structured facts the source already gives. They take precedence over the LLM (see job-merge.ts). */
export interface JobHints {
  title?: string;
  company?: string | null;
  seniority?: Seniority;
  modality?: Modality;
  isInternship?: boolean;
  salary?: ExtractedSalary;
  publishedAt?: Date;
}

export interface JobInput {
  /** Plain-text posting for the LLM, "Label: value" lines first. */
  text: string;
  hints: JobHints;
}

export function truncate(text: string, max = MAX_POSTING_CHARS): string {
  return text.length <= max ? text : `${text.slice(0, max)}…`;
}
