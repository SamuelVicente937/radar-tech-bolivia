import { z } from 'zod';

export const SENIORITY = {
  INTERN: 'INTERN',
  JUNIOR: 'JUNIOR',
  MID: 'MID',
  SENIOR: 'SENIOR',
  LEAD: 'LEAD',
  UNKNOWN: 'UNKNOWN',
} as const;

export type Seniority = (typeof SENIORITY)[keyof typeof SENIORITY];

export const MODALITY = {
  ONSITE: 'ONSITE',
  HYBRID: 'HYBRID',
  REMOTE: 'REMOTE',
  UNKNOWN: 'UNKNOWN',
} as const;

export type Modality = (typeof MODALITY)[keyof typeof MODALITY];

export const SALARY_CURRENCY = {
  BOB: 'BOB',
  USD: 'USD',
} as const;

export type SalaryCurrency = (typeof SALARY_CURRENCY)[keyof typeof SALARY_CURRENCY];

export const SUMMARY_MAX_LENGTH = 280;

export const ExtractedSalary = z.object({
  min: z.number().nullable(),
  max: z.number().nullable(),
  currency: z.enum(SALARY_CURRENCY).nullable(),
});

export type ExtractedSalary = z.infer<typeof ExtractedSalary>;

export const ExtractedSkill = z.object({
  name: z.string(),
  required: z.boolean(),
});

export type ExtractedSkill = z.infer<typeof ExtractedSkill>;

/** What the LLM must return for one job posting (spec §7.2). */
export const ExtractedJob = z.object({
  title: z.string(),
  company: z.string().nullable(),
  city: z.string().nullable(),
  seniority: z.enum(SENIORITY),
  modality: z.enum(MODALITY),
  isInternship: z.boolean(),
  salary: ExtractedSalary,
  skills: z.array(ExtractedSkill),
  summary: z.string().max(SUMMARY_MAX_LENGTH),
});

export type ExtractedJob = z.infer<typeof ExtractedJob>;
