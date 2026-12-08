import { describe, expect, it } from 'bun:test';
import { JOBS_PAGE_SIZE_DEFAULT, JOBS_PAGE_SIZE_MAX, JobsQuery } from './jobs';

describe('JobsQuery', () => {
  it('applies pagination defaults when no params are given', () => {
    const query = JobsQuery.parse({});

    expect(query.page).toBe(1);
    expect(query.pageSize).toBe(JOBS_PAGE_SIZE_DEFAULT);
  });

  it('coerces query-string values into typed filters', () => {
    const query = JobsQuery.parse({
      q: '  react  ',
      skill: 'NestJS',
      seniority: 'SENIOR',
      modality: 'REMOTE',
      internship: 'true',
      page: '3',
      pageSize: '50',
    });

    expect(query).toMatchObject({
      q: 'react',
      skill: 'nestjs',
      seniority: 'SENIOR',
      modality: 'REMOTE',
      internship: true,
      page: 3,
      pageSize: 50,
    });
  });

  it('turns from/to dates into a half-open range that includes the whole "to" day', () => {
    const query = JobsQuery.parse({ from: '2026-11-01', to: '2026-11-30' });

    expect(query.from?.toISOString()).toBe('2026-11-01T00:00:00.000Z');
    expect(query.to?.toISOString()).toBe('2026-12-01T00:00:00.000Z');
  });

  it.each([
    ['pageSize above the maximum', { pageSize: String(JOBS_PAGE_SIZE_MAX + 1) }],
    ['page below 1', { page: '0' }],
    ['unknown seniority', { seniority: 'GURU' }],
    ['internship that is not a boolean', { internship: 'yes' }],
    ['malformed date', { from: '01/11/2026' }],
    ['from after to', { from: '2026-12-01', to: '2026-11-01' }],
  ])('rejects %s', (_label, input) => {
    expect(JobsQuery.safeParse(input).success).toBe(false);
  });
});
