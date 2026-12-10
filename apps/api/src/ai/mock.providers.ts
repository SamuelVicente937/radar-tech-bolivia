import { createHash } from 'node:crypto';
import { type ExtractedJob, SUMMARY_MAX_LENGTH } from '@radar/shared';
import { EMBEDDING_DIMENSIONS, type EmbeddingProvider, type LlmProvider } from './ai.types';
import type { ExtractedCv } from './cv-prompts';

export type MockExtractor = (text: string) => ExtractedJob | Promise<ExtractedJob>;
export type MockCvExtractor = (text: string) => ExtractedCv | Promise<ExtractedCv>;

const CV_SEGMENT_SEPARATOR = /[\n,;:•|]+/;
const CV_SEGMENT_MAX_LENGTH = 40;

function headerValue(text: string, label: string): string | null {
  const match = new RegExp(`^${label}:\\s*(.+)$`, 'im').exec(text);
  return match?.[1]?.trim() || null;
}

/** Offline extraction from the "Label: value" header lines that job-input.ts produces. */
export const headerExtractor: MockExtractor = (text) => ({
  title: headerValue(text, 'Title') ?? 'Untitled',
  company: headerValue(text, 'Company'),
  city: null,
  seniority: 'UNKNOWN',
  modality: 'UNKNOWN',
  isInternship: false,
  salary: { min: null, max: null, currency: null },
  skills: [],
  summary: (headerValue(text, 'Description') ?? '').slice(0, SUMMARY_MAX_LENGTH),
});

/**
 * Offline CV extraction: the first line is the role and every short segment between line
 * breaks, commas, semicolons, colons or bullets is a skill candidate (the catalog drops the rest).
 */
export const segmentCvExtractor: MockCvExtractor = (text) => {
  const segments = text
    .split(CV_SEGMENT_SEPARATOR)
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0 && segment.length <= CV_SEGMENT_MAX_LENGTH);
  return {
    role: text.trim().split('\n')[0]?.trim() ?? '',
    summary: '',
    skills: [...new Set(segments)],
  };
};

/** Deterministic LLM for tests and for running without AI. */
export class MockLlmProvider implements LlmProvider {
  readonly name = 'mock';

  constructor(
    private readonly extractor: MockExtractor = headerExtractor,
    private readonly cvExtractor: MockCvExtractor = segmentCvExtractor,
  ) {}

  async extractJob(text: string): Promise<ExtractedJob> {
    return this.extractor(text);
  }

  async extractCv(text: string): Promise<ExtractedCv> {
    return this.cvExtractor(text);
  }
}

/** Deterministic unit vector derived from a hash of the text: equal texts give equal vectors. */
export class MockEmbeddingProvider implements EmbeddingProvider {
  readonly name = 'mock';

  async embed(text: string): Promise<number[]> {
    const vector: number[] = [];
    for (let block = 0; vector.length < EMBEDDING_DIMENSIONS; block += 1) {
      const digest = createHash('sha256').update(`${block}:${text}`).digest();
      for (let i = 0; i < digest.length && vector.length < EMBEDDING_DIMENSIONS; i += 1) {
        vector.push((digest[i] ?? 0) / 127.5 - 1);
      }
    }
    const norm = Math.hypot(...vector) || 1;
    return vector.map((v) => v / norm);
  }
}
