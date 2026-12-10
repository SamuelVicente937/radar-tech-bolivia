import { describe, expect, it } from 'bun:test';
import type { JobSkillItem } from '@radar/shared';
import { scoreJob, topMissingSkills } from './match-scoring';

const skill = (slug: string, required = true): JobSkillItem => ({
  slug,
  name: slug.toUpperCase(),
  category: 'backend',
  required,
});

describe('scoreJob', () => {
  it('weights similarity 0.6 and required-skill coverage 0.4', () => {
    const result = scoreJob(0.5, [skill('a'), skill('b'), skill('c', false)], new Set(['a']));

    expect(result.skillCoverage).toBeCloseTo(1 / 2);
    expect(result.score).toBeCloseTo(0.6 * 0.5 + 0.4 * 0.5);
  });

  it('ignores optional skills in the coverage when the job has required ones', () => {
    const result = scoreJob(0, [skill('a'), skill('b', false)], new Set(['b']));

    expect(result.skillCoverage).toBe(0);
  });

  it('uses all skills when the job has no required skill', () => {
    const result = scoreJob(0, [skill('a', false), skill('b', false)], new Set(['b']));

    expect(result.skillCoverage).toBeCloseTo(1 / 2);
  });

  it('gives zero coverage to a job without skills', () => {
    const result = scoreJob(0.8, [], new Set(['a']));

    expect(result.skillCoverage).toBe(0);
    expect(result.score).toBeCloseTo(0.48);
  });

  it('splits job skills into matched and missing, required missing ones first', () => {
    const result = scoreJob(
      0,
      [skill('opt', false), skill('a'), skill('req'), skill('opt2', false)],
      new Set(['a']),
    );

    expect(result.matchedSkills.map((s) => s.slug)).toEqual(['a']);
    expect(result.missingSkills.map((s) => s.slug)).toEqual(['req', 'opt', 'opt2']);
  });
});

describe('topMissingSkills', () => {
  it('counts missing coverage skills across jobs, most frequent first, ties by name', () => {
    const cv = new Set<string>();
    const jobs = [
      [skill('go'), skill('rust'), skill('nice', false)],
      [skill('rust'), skill('aws')],
      [skill('rust'), skill('go')],
    ].map((skills) => scoreJob(0, skills, cv));

    expect(topMissingSkills(jobs, 3)).toEqual([
      { slug: 'rust', name: 'RUST', category: 'backend', jobs: 3 },
      { slug: 'go', name: 'GO', category: 'backend', jobs: 2 },
      { slug: 'aws', name: 'AWS', category: 'backend', jobs: 1 },
    ]);
  });

  it('counts optional skills only for jobs whose coverage uses them', () => {
    const jobs = [
      scoreJob(0, [skill('a', false)], new Set()),
      scoreJob(0, [skill('b'), skill('a', false)], new Set()),
    ];

    expect(topMissingSkills(jobs, 10).map((s) => [s.slug, s.jobs])).toEqual([
      ['a', 1],
      ['b', 1],
    ]);
  });
});
