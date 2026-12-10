import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import {
  ByCityResponse,
  CompaniesResponse,
  StatsOverview,
  TRENDS_WEEKS_DEFAULT,
  TrendsResponse,
} from '@radar/shared';
import request from 'supertest';
import { createTestApp, type TestApp } from './support/test-app';
import { TestData } from './support/test-data';

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;

function isoDay(offsetDays: number): string {
  return new Date(Date.now() - offsetDays * DAY_MS).toISOString().slice(0, 10);
}

/**
 * The dashboard's global filters (city, seniority, date range) on the stats endpoints.
 * Every test filters by a city unique to this run, so results are exact, not deltas.
 */
describe('Stats endpoints with dashboard filters', () => {
  let ctx: TestApp;
  let data: TestData;
  let city: string;
  let companyA: string;
  let companyB: string;
  let skillId: string;

  async function get(path: string): Promise<unknown> {
    const res = await request(ctx.app.getHttpServer()).get(path);
    expect(res.status).toBe(200);
    return res.body as unknown;
  }

  function withCity(path: string, params = ''): string {
    return `${path}?city=${encodeURIComponent(city)}${params ? `&${params}` : ''}`;
  }

  beforeAll(async () => {
    ctx = await createTestApp(undefined, { disableCache: true });
    data = new TestData(ctx.prisma);
    city = data.city('Filters City');
    companyA = `Filters A ${data.tag}`;
    companyB = `Filters B ${data.tag}`;
    skillId = await data.skill('Filtered');
    const skills = [{ skillId }];

    const first = await data.job({
      city,
      company: companyA,
      seniority: 'SENIOR',
      modality: 'REMOTE',
      publishedAt: new Date(),
      skills,
    });
    await data.job({
      city,
      company: companyA,
      seniority: 'SENIOR',
      modality: 'REMOTE',
      publishedAt: new Date(Date.now() - 2 * WEEK_MS),
      skills,
    });
    await data.job({
      city,
      company: companyB,
      seniority: 'JUNIOR',
      modality: 'HYBRID',
      publishedAt: new Date(Date.now() - 3 * DAY_MS),
      skills,
    });
    await data.job({
      city,
      company: companyB,
      seniority: 'JUNIOR',
      modality: 'ONSITE',
      publishedAt: new Date(Date.now() - 40 * DAY_MS),
    });
    await data.job({ city, company: companyA, modality: 'REMOTE', duplicateOfId: first, skills });
  });

  afterAll(async () => {
    await data.cleanup();
    await ctx.app.close();
  });

  describe('GET /stats/overview', () => {
    it('counts only the jobs of the filtered city, with a per-modality breakdown', async () => {
      const overview = StatsOverview.parse(await get(withCity('/stats/overview')));

      expect(overview).toEqual({
        totalJobs: 4,
        totalCompanies: 2,
        remotePercent: 50,
        jobsLastWeek: 2,
        modality: { REMOTE: 2, HYBRID: 1, ONSITE: 1, UNKNOWN: 0 },
      });
    });

    it('combines seniority and date range filters', async () => {
      const overview = StatsOverview.parse(
        await get(
          withCity('/stats/overview', `seniority=SENIOR&from=${isoDay(7)}&to=${isoDay(0)}`),
        ),
      );

      expect(overview).toMatchObject({ totalJobs: 1, totalCompanies: 1, remotePercent: 100 });
    });

    it('sums the modality breakdown to the total without filters', async () => {
      const overview = StatsOverview.parse(await get('/stats/overview'));
      const sum = Object.values(overview.modality).reduce((total, count) => total + count, 0);

      expect(sum).toBe(overview.totalJobs);
    });
  });

  describe('GET /stats/by-city', () => {
    it('applies the seniority filter to counts and top skills', async () => {
      const { items } = ByCityResponse.parse(
        await get(withCity('/stats/by-city', 'seniority=JUNIOR')),
      );

      expect(items).toEqual([
        {
          city,
          count: 2,
          topSkills: [
            { slug: data.skillSlug('Filtered'), name: 'Filtered', category: 'backend', count: 1 },
          ],
        },
      ]);
    });
  });

  describe('GET /stats/companies', () => {
    it('ranks only the companies with jobs matching the filters', async () => {
      const all = CompaniesResponse.parse(await get(withCity('/stats/companies')));
      const recent = CompaniesResponse.parse(
        await get(withCity('/stats/companies', `from=${isoDay(30)}`)),
      );

      expect(all.items).toEqual([
        { name: companyA, count: 2 },
        { name: companyB, count: 2 },
      ]);
      expect(recent.items).toEqual([
        { name: companyA, count: 2 },
        { name: companyB, count: 1 },
      ]);
    });
  });

  describe('GET /stats/trends', () => {
    it('charts only the jobs and skills of the filtered city and seniority', async () => {
      const trends = TrendsResponse.parse(await get(withCity('/stats/trends', 'seniority=SENIOR')));
      const last = TRENDS_WEEKS_DEFAULT - 1;
      const counts = trends.jobs.map((point) => point.count);

      expect(counts[last]).toBe(1);
      expect(counts[last - 2]).toBe(1);
      expect(counts.reduce((total, count) => total + count, 0)).toBe(2);
      expect(trends.skills.map((skill) => skill.slug)).toEqual([data.skillSlug('Filtered')]);
      expect(trends.skills[0]?.points[last]?.count).toBe(1);
    });
  });

  it.each([
    ['/stats/overview', 'seniority=GURU'],
    ['/stats/by-city', 'from=2026-12-31&to=2026-01-01'],
    ['/stats/companies', 'to=not-a-date'],
    ['/stats/trends', 'seniority=GURU'],
  ])('rejects invalid filters on %s with 400', async (path, params) => {
    const res = await request(ctx.app.getHttpServer()).get(`${path}?${params}`);

    expect(res.status).toBe(400);
  });
});
