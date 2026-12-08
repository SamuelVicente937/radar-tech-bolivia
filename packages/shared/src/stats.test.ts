import { describe, expect, it } from 'bun:test';
import {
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
