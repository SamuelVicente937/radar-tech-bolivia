import { MODALITY, SALARY_CURRENCY, SENIORITY } from '@radar/shared';
import { z } from 'zod';

export const SEED_FILE_VERSION = 1;
export const EMBEDDING_DIMENSIONS = 1024;

const SeedJobSkill = z.object({ slug: z.string().min(1), required: z.boolean() });

/**
 * One processed job: what the API serves plus the raw-job identity. It holds no posting
 * description, only the AI summary (spec §2: never republish full descriptions).
 */
export const SeedJobSchema = z.object({
  source: z.string().min(1),
  externalId: z.string().min(1),
  url: z.url(),
  contentHash: z.string().min(1),
  fetchedAt: z.iso.datetime(),
  title: z.string().min(1),
  company: z.string().min(1).nullable(),
  city: z.string().min(1).nullable(),
  country: z.string().length(2),
  seniority: z.enum(SENIORITY),
  modality: z.enum(MODALITY),
  isInternship: z.boolean(),
  salaryMin: z.number().int().nullable(),
  salaryMax: z.number().int().nullable(),
  salaryCurrency: z.enum(SALARY_CURRENCY).nullable(),
  summary: z.string().nullable(),
  publishedAt: z.iso.datetime().nullable(),
  /** externalId of the job this one duplicates (same source), or null. */
  duplicateOf: z.string().min(1).nullable(),
  skills: z.array(SeedJobSkill),
  embedding: z.array(z.number()).length(EMBEDDING_DIMENSIONS),
});

export const SeedFileSchema = z.object({
  version: z.literal(SEED_FILE_VERSION),
  generatedAt: z.iso.datetime(),
  jobs: z.array(SeedJobSchema),
});

export type SeedJob = z.infer<typeof SeedJobSchema>;
export type SeedFile = z.infer<typeof SeedFileSchema>;

/** data/seed/jobs.seed.json, relative to the repository root. */
export const SEED_FILE_PATH = 'data/seed/jobs.seed.json';
