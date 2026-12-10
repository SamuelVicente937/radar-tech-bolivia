import { MATCH_SCORE_WEIGHT, type JobSkillItem, type MissingSkill } from '@radar/shared';

export interface JobScore {
  score: number;
  skillCoverage: number;
  matchedSkills: JobSkillItem[];
  /** Every job skill the CV lacks, required ones first. */
  missingSkills: JobSkillItem[];
  /** The missing skills that count against the coverage. */
  missingCoverageSkills: JobSkillItem[];
}

/**
 * Spec §8.1: 0.6 × similarity + 0.4 × (matched required skills / required skills).
 * A job without required skills is measured against all its skills; one without skills gets 0.
 */
export function scoreJob(
  similarity: number,
  jobSkills: readonly JobSkillItem[],
  cvSlugs: ReadonlySet<string>,
): JobScore {
  const required = jobSkills.filter((skill) => skill.required);
  const coverageBasis = required.length > 0 ? required : jobSkills;
  const has = (skill: JobSkillItem) => cvSlugs.has(skill.slug);

  const covered = coverageBasis.filter(has).length;
  const skillCoverage = coverageBasis.length > 0 ? covered / coverageBasis.length : 0;
  const missing = jobSkills.filter((skill) => !has(skill));

  return {
    score: MATCH_SCORE_WEIGHT.SIMILARITY * similarity + MATCH_SCORE_WEIGHT.SKILLS * skillCoverage,
    skillCoverage,
    matchedSkills: jobSkills.filter(has),
    missingSkills: [...missing.filter((s) => s.required), ...missing.filter((s) => !s.required)],
    missingCoverageSkills: coverageBasis.filter((skill) => !has(skill)),
  };
}

/** The skills that most matched jobs miss, by job count, ties broken by name. */
export function topMissingSkills(scores: readonly JobScore[], limit: number): MissingSkill[] {
  const counts = new Map<string, MissingSkill>();
  for (const { missingCoverageSkills } of scores) {
    for (const { slug, name, category } of missingCoverageSkills) {
      const current = counts.get(slug);
      counts.set(slug, { slug, name, category, jobs: (current?.jobs ?? 0) + 1 });
    }
  }
  return [...counts.values()]
    .sort((a, b) => b.jobs - a.jobs || a.name.localeCompare(b.name))
    .slice(0, limit);
}
