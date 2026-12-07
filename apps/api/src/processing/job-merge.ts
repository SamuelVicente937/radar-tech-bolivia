import type { ExtractedJob, ExtractedSalary } from '@radar/shared';
import type { JobHints } from './job-input.types';

function cleanSalary(salary: ExtractedSalary): ExtractedSalary {
  const hasAmount = salary.min !== null || salary.max !== null;
  return hasAmount ? salary : { min: null, max: null, currency: null };
}

/**
 * Combines the LLM extraction with the facts the source states explicitly.
 * Source facts win (Get on Board's terms also require showing its data unchanged), except that
 * a LEAD read from the text is kept over a generic "Senior" level.
 */
export function mergeWithHints(extracted: ExtractedJob, hints: JobHints): ExtractedJob {
  const seniority =
    hints.seniority === undefined ||
    (hints.seniority === 'SENIOR' && extracted.seniority === 'LEAD')
      ? extracted.seniority
      : hints.seniority;

  return {
    ...extracted,
    title: hints.title ?? extracted.title,
    company: hints.company === undefined ? extracted.company : hints.company,
    seniority,
    modality: hints.modality ?? extracted.modality,
    isInternship: hints.isInternship === true || extracted.isInternship,
    salary: cleanSalary(hints.salary ?? extracted.salary),
  };
}
