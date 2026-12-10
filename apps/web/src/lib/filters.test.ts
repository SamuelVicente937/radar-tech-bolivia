import { describe, expect, it } from 'bun:test';
import { parseDashboardFilters, parseJobsSearch, toSearchParams } from './filters';

describe('parseDashboardFilters', () => {
  it('reads the global dashboard filters from the URL', () => {
    const filters = parseDashboardFilters(
      new URLSearchParams('city=La%20Paz&seniority=SENIOR&from=2026-11-01&to=2026-11-30'),
    );

    expect(filters).toEqual({
      city: 'La Paz',
      seniority: 'SENIOR',
      from: '2026-11-01',
      to: '2026-11-30',
    });
  });

  it('drops values the API would reject instead of failing the whole page', () => {
    const filters = parseDashboardFilters(
      new URLSearchParams('city=%20&seniority=GURU&from=01/11/2026&to=2026-11-30'),
    );

    expect(filters).toEqual({ to: '2026-11-30' });
  });

  it('drops both dates when from is after to', () => {
    const filters = parseDashboardFilters(new URLSearchParams('from=2026-12-01&to=2026-11-01'));

    expect(filters).toEqual({});
  });
});

describe('parseJobsSearch', () => {
  it('reads search, filters and page', () => {
    const search = parseJobsSearch(
      new URLSearchParams('q=react&skill=nestjs&modality=REMOTE&internship=true&page=3'),
    );

    expect(search).toEqual({
      q: 'react',
      skill: 'nestjs',
      modality: 'REMOTE',
      internship: true,
      page: 3,
    });
  });

  it('defaults to page 1 and ignores invalid values', () => {
    const search = parseJobsSearch(new URLSearchParams('page=-2&modality=SPACE&internship=maybe'));

    expect(search).toEqual({ page: 1 });
  });
});

describe('toSearchParams', () => {
  it('keeps only defined, non-empty values', () => {
    const params = toSearchParams({
      q: 'react',
      city: '',
      seniority: undefined,
      internship: false,
      page: 2,
    });

    expect(params.toString()).toBe('q=react&internship=false&page=2');
  });
});
