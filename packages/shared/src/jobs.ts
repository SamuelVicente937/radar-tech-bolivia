import { z } from 'zod';
import { ExtractedSalary, MODALITY, SENIORITY } from './extracted-job';
import {
  BooleanParam,
  DATE_RANGE_ERROR,
  FromDateParam,
  isValidDateRange,
  limitParam,
  OptionalTextParam,
  ToDateParam,
} from './query-params';

export const JOBS_PAGE_SIZE_DEFAULT = 20;
export const JOBS_PAGE_SIZE_MAX = 100;
export const SIMILAR_JOBS_LIMIT = 5;

export const JobsQuery = z
  .object({
    q: OptionalTextParam,
    skill: z.string().trim().toLowerCase().min(1).max(100).optional(),
    city: OptionalTextParam,
    seniority: z.enum(SENIORITY).optional(),
    modality: z.enum(MODALITY).optional(),
    internship: BooleanParam.optional(),
    from: FromDateParam.optional(),
    to: ToDateParam.optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: limitParam(JOBS_PAGE_SIZE_DEFAULT, JOBS_PAGE_SIZE_MAX),
  })
  .refine(isValidDateRange, DATE_RANGE_ERROR);

export type JobsQuery = z.infer<typeof JobsQuery>;

export const JobSkillItem = z.object({
  slug: z.string(),
  name: z.string(),
  category: z.string(),
  required: z.boolean(),
});

export type JobSkillItem = z.infer<typeof JobSkillItem>;

export const JobListItem = z.object({
  id: z.string(),
  title: z.string(),
  company: z.string().nullable(),
  city: z.string().nullable(),
  seniority: z.enum(SENIORITY),
  modality: z.enum(MODALITY),
  isInternship: z.boolean(),
  salary: ExtractedSalary,
  publishedAt: z.iso.datetime().nullable(),
  skills: z.array(JobSkillItem),
});

export type JobListItem = z.infer<typeof JobListItem>;

export const JobsPage = z.object({
  items: z.array(JobListItem),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
  totalPages: z.number().int(),
});

export type JobsPage = z.infer<typeof JobsPage>;

export const JobDetail = JobListItem.extend({
  summary: z.string().nullable(),
  url: z.string(),
  country: z.string(),
  duplicateOfId: z.string().nullable(),
  /** Where the job came from (`getonbrd`, `csv`...): decides the attribution shown. */
  source: z.string(),
});

export type JobDetail = z.infer<typeof JobDetail>;

export const SimilarJob = JobListItem.extend({
  /** Cosine similarity in [-1, 1]; higher is more similar. */
  similarity: z.number(),
});

export type SimilarJob = z.infer<typeof SimilarJob>;

export const SimilarJobsResponse = z.object({ items: z.array(SimilarJob) });

export type SimilarJobsResponse = z.infer<typeof SimilarJobsResponse>;
