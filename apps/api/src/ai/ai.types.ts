import type { ExtractedJob } from '@radar/shared';
import type { ExtractedCv } from './cv-prompts';

export const EMBEDDING_DIMENSIONS = 1024;

export const LLM_PROVIDER = Symbol('LLM_PROVIDER');
export const EMBEDDING_PROVIDER = Symbol('EMBEDDING_PROVIDER');

export interface LlmProvider {
  readonly name: string;
  /** Returns an extraction already validated against the ExtractedJob schema. */
  extractJob(text: string): Promise<ExtractedJob>;
  /** Returns the role, summary and skills of a CV, validated against the ExtractedCv schema. */
  extractCv(text: string): Promise<ExtractedCv>;
}

export interface EmbeddingProvider {
  readonly name: string;
  /** Returns a vector of EMBEDDING_DIMENSIONS numbers. */
  embed(text: string): Promise<number[]>;
}

/** The LLM answered, but its output never matched the schema (after the retry). */
export class ExtractionError extends Error {
  override readonly name = 'ExtractionError';
}
