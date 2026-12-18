import {
  SALARY_CURRENCY,
  type JobDetail,
  type JobListItem,
  type JobSkillItem,
  type SalaryCurrency,
} from '@radar/shared';
import type { Prisma } from '../generated/prisma/client';

export const JOB_LIST_SELECT = {
  id: true,
  title: true,
  city: true,
  seniority: true,
  modality: true,
  isInternship: true,
  salaryMin: true,
  salaryMax: true,
  salaryCurrency: true,
  publishedAt: true,
  company: { select: { name: true } },
  skills: {
    select: { required: true, skill: { select: { slug: true, name: true, category: true } } },
  },
} satisfies Prisma.JobSelect;

export const JOB_DETAIL_SELECT = {
  ...JOB_LIST_SELECT,
  summary: true,
  url: true,
  country: true,
  duplicateOfId: true,
  rawJob: { select: { source: true } },
} satisfies Prisma.JobSelect;

type JobListRow = Prisma.JobGetPayload<{ select: typeof JOB_LIST_SELECT }>;
type JobDetailRow = Prisma.JobGetPayload<{ select: typeof JOB_DETAIL_SELECT }>;

const CURRENCIES: readonly string[] = Object.values(SALARY_CURRENCY);

function toCurrency(value: string | null): SalaryCurrency | null {
  return value !== null && CURRENCIES.includes(value) ? (value as SalaryCurrency) : null;
}

/** Required skills first, then alphabetical, so clients get a stable order. */
function toSkills(rows: JobListRow['skills']): JobSkillItem[] {
  return rows
    .map(({ required, skill }) => ({ ...skill, required }))
    .sort((a, b) => Number(b.required) - Number(a.required) || a.name.localeCompare(b.name));
}

export function toJobListItem(row: JobListRow): JobListItem {
  return {
    id: row.id,
    title: row.title,
    company: row.company?.name ?? null,
    city: row.city,
    seniority: row.seniority,
    modality: row.modality,
    isInternship: row.isInternship,
    salary: {
      min: row.salaryMin,
      max: row.salaryMax,
      currency: toCurrency(row.salaryCurrency),
    },
    publishedAt: row.publishedAt?.toISOString() ?? null,
    skills: toSkills(row.skills),
  };
}

export function toJobDetail(row: JobDetailRow): JobDetail {
  return {
    ...toJobListItem(row),
    summary: row.summary,
    url: row.url,
    country: row.country,
    duplicateOfId: row.duplicateOfId,
    source: row.rawJob.source,
  };
}
