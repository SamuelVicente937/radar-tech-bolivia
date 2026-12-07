import type { Modality, Seniority } from '@radar/shared';
import { z } from 'zod';
import { htmlToText } from '../html-to-text';
import { type JobHints, type JobInput, truncate } from '../job-input.types';

// Lookup tables from https://www.getonbrd.com/api/v0/seniorities and /modalities.
const SENIORITY_BY_ID: Record<number, { label: string; seniority: Seniority }> = {
  1: { label: 'No experience required', seniority: 'JUNIOR' },
  2: { label: 'Junior', seniority: 'JUNIOR' },
  3: { label: 'Semi Senior', seniority: 'MID' },
  4: { label: 'Senior', seniority: 'SENIOR' },
  5: { label: 'Expert', seniority: 'SENIOR' },
};

const INTERNSHIP_MODALITY_ID = 4;
const EMPLOYMENT_BY_ID: Record<number, string> = {
  1: 'Full time',
  2: 'Part time',
  3: 'Freelance',
  [INTERNSHIP_MODALITY_ID]: 'Internship',
};

const RelationId = z.object({ data: z.object({ id: z.coerce.number() }).nullish() }).nullish();
const OptionalText = z.string().nullish();

const GetOnBoardJob = z.object({
  attributes: z.object({
    title: z.string(),
    description: OptionalText,
    description_headline: OptionalText,
    functions: OptionalText,
    functions_headline: OptionalText,
    desirable: OptionalText,
    desirable_headline: OptionalText,
    remote: z.boolean().nullish(),
    remote_modality: OptionalText,
    countries: z.array(z.string()).nullish(),
    min_salary: z.number().nullish(),
    max_salary: z.number().nullish(),
    published_at: z.number().nullish(),
    category_name: OptionalText,
    seniority: RelationId,
    modality: RelationId,
    company: z
      .object({ data: z.object({ attributes: z.object({ name: z.string() }) }).nullish() })
      .nullish(),
  }),
});

function modalityOf(
  remote: boolean | null | undefined,
  remoteModality: string | null | undefined,
): Modality {
  if (remoteModality === 'hybrid') return 'HYBRID';
  if (remoteModality === 'no_remote') return 'ONSITE';
  if (remote) return 'REMOTE';
  return 'UNKNOWN';
}

function section(
  headline: string | null | undefined,
  fallback: string,
  html: string | null | undefined,
): string | null {
  const body = htmlToText(html);
  return body ? `${headline?.trim() || fallback}:\n${body}` : null;
}

/** Get on Board payload (search/jobs with expand=company) → LLM text + structured hints. */
export function getOnBoardInput(payload: unknown): JobInput {
  const a = GetOnBoardJob.parse(payload).attributes;
  const company = a.company?.data?.attributes.name ?? null;
  const seniorityInfo = a.seniority?.data ? SENIORITY_BY_ID[a.seniority.data.id] : undefined;
  const modalityId = a.modality?.data?.id;
  const isInternship = modalityId === INTERNSHIP_MODALITY_ID;
  const modality = modalityOf(a.remote, a.remote_modality);
  const hasSalary = a.min_salary != null || a.max_salary != null;

  const hints: JobHints = {
    title: a.title,
    company,
    modality: modality === 'UNKNOWN' ? undefined : modality,
    isInternship,
    seniority: isInternship ? 'INTERN' : seniorityInfo?.seniority,
    salary: hasSalary
      ? { min: a.min_salary ?? null, max: a.max_salary ?? null, currency: 'USD' }
      : undefined,
    publishedAt: a.published_at ? new Date(a.published_at * 1000) : undefined,
  };

  const header = [
    `Title: ${a.title}`,
    `Company: ${company ?? 'not stated'}`,
    `Location: ${[modality === 'UNKNOWN' ? null : modality.toLowerCase(), ...(a.countries ?? [])].filter(Boolean).join(', ') || 'not stated'}`,
    `Seniority: ${seniorityInfo?.label ?? 'not stated'}`,
    `Employment: ${(modalityId && EMPLOYMENT_BY_ID[modalityId]) || 'not stated'}`,
    `Salary: ${hasSalary ? `USD ${a.min_salary ?? '?'} - ${a.max_salary ?? '?'} per month` : 'not stated'}`,
    `Category: ${a.category_name ?? 'not stated'}`,
  ];
  const sections = [
    section(a.functions_headline, 'Role', a.functions),
    section(a.description_headline, 'Requirements', a.description),
    section(a.desirable_headline, 'Nice to have', a.desirable),
  ].filter((s): s is string => s !== null);

  return { text: truncate([...header, '', ...sections].join('\n')), hints };
}
