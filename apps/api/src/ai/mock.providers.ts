import { createHash } from 'node:crypto';
import { type ExtractedJob, SUMMARY_MAX_LENGTH } from '@radar/shared';
import { EMBEDDING_DIMENSIONS, type EmbeddingProvider, type LlmProvider } from './ai.types';

export type MockExtractor = (text: string) => ExtractedJob | Promise<ExtractedJob>;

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

/** Deterministic LLM for tests and for running without AI. */
export class MockLlmProvider implements LlmProvider {
  readonly name = 'mock';

  constructor(private readonly extractor: MockExtractor = headerExtractor) {}

  async extractJob(text: string): Promise<ExtractedJob> {
    return this.extractor(text);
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
