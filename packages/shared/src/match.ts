import { z } from 'zod';
import { JobListItem, JobSkillItem } from './jobs';

/** Spec §8.1: the 20 nearest jobs by embedding are scored and returned. */
export const MATCH_RESULTS_LIMIT = 20;
export const TOP_MISSING_SKILLS_LIMIT = 10;
export const CV_PDF_MAX_BYTES = 5 * 1024 * 1024;
export const CV_TEXT_MIN_LENGTH = 50;
export const CV_TEXT_MAX_LENGTH = 50_000;

/** Score = 0.6 × vector similarity + 0.4 × skill coverage (spec §8.1). */
export const MATCH_SCORE_WEIGHT = {
  SIMILARITY: 0.6,
  SKILLS: 0.4,
} as const;

/** Body of POST /match when the CV is sent as plain text instead of a PDF. */
export const MatchTextBody = z.object({
  text: z
    .string({ error: 'Send the CV as a PDF in "file" or as plain text in "text".' })
    .trim()
    .min(CV_TEXT_MIN_LENGTH, {
      error: `The CV text must have at least ${CV_TEXT_MIN_LENGTH} characters.`,
    })
    .max(CV_TEXT_MAX_LENGTH, {
      error: `The CV text must have at most ${CV_TEXT_MAX_LENGTH} characters.`,
    }),
});

export type MatchTextBody = z.infer<typeof MatchTextBody>;

export const CvSkill = z.object({
  slug: z.string(),
  name: z.string(),
  category: z.string(),
});

export type CvSkill = z.infer<typeof CvSkill>;

export const MatchItem = JobListItem.extend({
  /** 0.6 × similarity + 0.4 × skillCoverage. */
  score: z.number(),
  /** Cosine similarity between the CV and the job embeddings. */
  similarity: z.number(),
  /** Share of the job's required skills (all its skills when none is required) found in the CV. */
  skillCoverage: z.number().min(0).max(1),
  matchedSkills: z.array(JobSkillItem),
  /** Job skills the CV lacks, required ones first. */
  missingSkills: z.array(JobSkillItem),
});

export type MatchItem = z.infer<typeof MatchItem>;

export const MissingSkill = CvSkill.extend({
  /** How many of the matched jobs ask for this skill and the CV lacks it. */
  jobs: z.number().int().positive(),
});

export type MissingSkill = z.infer<typeof MissingSkill>;

export const MatchResponse = z.object({
  cvSkills: z.array(CvSkill),
  items: z.array(MatchItem),
  topMissingSkills: z.array(MissingSkill),
});

export type MatchResponse = z.infer<typeof MatchResponse>;
