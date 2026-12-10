import { describe, expect, it } from 'bun:test';
import {
  StatsFiltersQuery,
  StatsOverview,
  TOP_SKILLS_LIMIT_DEFAULT,
  TopSkillsQuery,
  TrendsQuery,
  TRENDS_WEEKS_DEFAULT,
} from './stats';

describe('TopSkillsQuery', () => {
  it('applies the default limit and accepts every filter', () => {
    const query = TopSkillsQuery.parse({
      city: 'La Paz',
      seniority: 'JUNIOR',
      category: 'frontend',
      from: '2026-11-01',
      to: '2026-11-30',
    });

    expect(query.limit).toBe(TOP_SKILLS_LIMIT_DEFAULT);
    expect(query.category).toBe('frontend');
    expect(query.to?.toISOString()).toBe('2026-12-01T00:00:00.000Z');
  });

  it('rejects an unknown category', () => {
    expect(TopSkillsQuery.safeParse({ category: 'blockchain' }).success).toBe(false);
  });
});

describe('TrendsQuery', () => {
  it('defaults to the last 12 weeks', () => {
    expect(TrendsQuery.parse({}).weeks).toBe(TRENDS_WEEKS_DEFAULT);
    expect(TRENDS_WEEKS_DEFAULT).toBe(12);
  });

  it('rejects a non-positive number of weeks', () => {
    expect(TrendsQuery.safeParse({ weeks: '0' }).success).toBe(false);
  });
});

describe('StatsFiltersQuery', () => {
  it('accepts the global dashboard filters', () => {
    const query = StatsFiltersQuery.parse({
      city: 'La Paz',
      seniority: 'MID',
      from: '2026-11-01',
      to: '2026-11-30',
    });

    expect(query).toMatchObject({ city: 'La Paz', seniority: 'MID' });
    expect(query.to?.toISOString()).toBe('2026-12-01T00:00:00.000Z');
  });

  it('rejects a range where from is after to', () => {
    expect(StatsFiltersQuery.safeParse({ from: '2026-12-02', to: '2026-12-01' }).success).toBe(
      false,
    );
  });
});

describe('StatsOverview', () => {
  it('requires a count for every modality', () => {
    const overview = {
      totalJobs: 3,
      totalCompanies: 1,
      remotePercent: 66.7,
      jobsLastWeek: 1,
      modality: { REMOTE: 2, HYBRID: 1, ONSITE: 0 },
    };

    expect(StatsOverview.safeParse(overview).success).toBe(false);
    expect(
      StatsOverview.safeParse({ ...overview, modality: { ...overview.modality, UNKNOWN: 0 } })
        .success,
    ).toBe(true);
  });
});
