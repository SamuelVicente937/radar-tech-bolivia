import { z } from 'zod';
import { MODALITY, SALARY_CURRENCY, SENIORITY } from './extracted-job';
import {
  DATE_RANGE_ERROR,
  FromDateParam,
  isValidDateRange,
  limitParam,
  OptionalTextParam,
  ToDateParam,
} from './query-params';

export const SKILL_CATEGORY = {
  FRONTEND: 'frontend',
  BACKEND: 'backend',
  DB: 'db',
  CLOUD: 'cloud',
  DATA: 'data',
  AI: 'ai',
  SOFT: 'soft',
  OTHER: 'other',
} as const;

export type SkillCategory = (typeof SKILL_CATEGORY)[keyof typeof SKILL_CATEGORY];

export const TOP_SKILLS_LIMIT_DEFAULT = 20;
export const TOP_SKILLS_LIMIT_MAX = 100;
export const TRENDS_WEEKS_DEFAULT = 12;
export const TRENDS_WEEKS_MAX = 52;
export const TRENDS_TOP_SKILLS = 5;
export const CITY_TOP_SKILLS = 5;
export const COMPANIES_LIMIT_DEFAULT = 10;
export const COMPANIES_LIMIT_MAX = 50;

// --- Shared dashboard filters ---

/** Global dashboard filters accepted by most stats endpoints. */
const statsFilterShape = {
  city: OptionalTextParam,
  seniority: z.enum(SENIORITY).optional(),
  from: FromDateParam.optional(),
  to: ToDateParam.optional(),
};

export const StatsFiltersQuery = z
  .object(statsFilterShape)
  .refine(isValidDateRange, DATE_RANGE_ERROR);

export type StatsFiltersQuery = z.infer<typeof StatsFiltersQuery>;

// --- /stats/overview ---

export const ModalityCounts = z.record(z.enum(MODALITY), z.number().int());

export type ModalityCounts = z.infer<typeof ModalityCounts>;

export const StatsOverview = z.object({
  totalJobs: z.number().int(),
  totalCompanies: z.number().int(),
  /** Share of jobs with REMOTE modality, 0-100 with one decimal. */
  remotePercent: z.number(),
  jobsLastWeek: z.number().int(),
  /** Number of jobs per modality; the values add up to `totalJobs`. */
  modality: ModalityCounts,
});

export type StatsOverview = z.infer<typeof StatsOverview>;

// --- /stats/top-skills ---

export const TopSkillsQuery = z
  .object({
    ...statsFilterShape,
    category: z.enum(SKILL_CATEGORY).optional(),
    limit: limitParam(TOP_SKILLS_LIMIT_DEFAULT, TOP_SKILLS_LIMIT_MAX),
  })
  .refine(isValidDateRange, DATE_RANGE_ERROR);

export type TopSkillsQuery = z.infer<typeof TopSkillsQuery>;

export const SkillCount = z.object({
  slug: z.string(),
  name: z.string(),
  category: z.string(),
  count: z.number().int(),
});

export type SkillCount = z.infer<typeof SkillCount>;

export const TopSkillItem = SkillCount.extend({
  /** Share of the matching jobs that ask for this skill, 0-100 with one decimal. */
  percent: z.number(),
});

export type TopSkillItem = z.infer<typeof TopSkillItem>;

export const TopSkillsResponse = z.object({
  /** Number of jobs matching the filters (the base for `percent`). */
  totalJobs: z.number().int(),
  items: z.array(TopSkillItem),
});

export type TopSkillsResponse = z.infer<typeof TopSkillsResponse>;

// --- /stats/trends ---

/** Trends take their window from `weeks`, so only city and seniority filter them. */
export const TrendsQuery = z.object({
  city: statsFilterShape.city,
  seniority: statsFilterShape.seniority,
  weeks: limitParam(TRENDS_WEEKS_DEFAULT, TRENDS_WEEKS_MAX),
});

export type TrendsQuery = z.infer<typeof TrendsQuery>;

export const WeekPoint = z.object({
  /** Monday of the week, `YYYY-MM-DD` (UTC). */
  weekStart: z.iso.date(),
  count: z.number().int(),
});

export type WeekPoint = z.infer<typeof WeekPoint>;

export const SkillTrend = z.object({
  slug: z.string(),
  name: z.string(),
  points: z.array(WeekPoint),
});

export type SkillTrend = z.infer<typeof SkillTrend>;

export const TrendsResponse = z.object({
  jobs: z.array(WeekPoint),
  skills: z.array(SkillTrend),
});

export type TrendsResponse = z.infer<typeof TrendsResponse>;

// --- /stats/by-city ---

export const CityStats = z.object({
  /** null groups the jobs whose city could not be determined. */
  city: z.string().nullable(),
  count: z.number().int(),
  topSkills: z.array(SkillCount),
});

export type CityStats = z.infer<typeof CityStats>;

export const ByCityResponse = z.object({ items: z.array(CityStats) });

export type ByCityResponse = z.infer<typeof ByCityResponse>;

// --- /stats/salaries ---

export const SalaryRange = z.object({
  seniority: z.enum(SENIORITY),
  currency: z.enum(SALARY_CURRENCY),
  count: z.number().int(),
  min: z.number().int().nullable(),
  max: z.number().int().nullable(),
  avgMin: z.number().int().nullable(),
  avgMax: z.number().int().nullable(),
});

export type SalaryRange = z.infer<typeof SalaryRange>;

export const SalariesResponse = z.object({ items: z.array(SalaryRange) });

export type SalariesResponse = z.infer<typeof SalariesResponse>;

// --- /stats/companies ---

export const CompaniesQuery = z
  .object({
    ...statsFilterShape,
    limit: limitParam(COMPANIES_LIMIT_DEFAULT, COMPANIES_LIMIT_MAX),
  })
  .refine(isValidDateRange, DATE_RANGE_ERROR);

export type CompaniesQuery = z.infer<typeof CompaniesQuery>;

export const CompanyCount = z.object({
  name: z.string(),
  count: z.number().int(),
});

export type CompanyCount = z.infer<typeof CompanyCount>;

export const CompaniesResponse = z.object({ items: z.array(CompanyCount) });

export type CompaniesResponse = z.infer<typeof CompaniesResponse>;
