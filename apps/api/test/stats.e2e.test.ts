import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import {
  ByCityResponse,
  CITY_TOP_SKILLS,
  CompaniesResponse,
  SalariesResponse,
  SENIORITY,
  StatsOverview,
  TRENDS_WEEKS_DEFAULT,
  TrendsResponse,
  type SalaryRange,
} from '@radar/shared';
import request from 'supertest';
import { createTestApp, type TestApp } from './support/test-app';
import { TestData } from './support/test-data';

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;

/**
 * These stats aggregate the whole database, so each test reads a baseline, adds its own
 * tagged rows and asserts the difference. The /stats cache is off for that reason.
 */
describe('Stats endpoints', () => {
  let ctx: TestApp;
  let data: TestData;

  async function get(path: string): Promise<unknown> {
    const res = await request(ctx.app.getHttpServer()).get(path);
    expect(res.status).toBe(200);
    return res.body as unknown;
  }

  beforeAll(async () => {
    ctx = await createTestApp(undefined, { disableCache: true });
    data = new TestData(ctx.prisma);
  });

  afterAll(async () => {
    await data.cleanup();
    await ctx.app.close();
  });

  describe('GET /stats/overview', () => {
    it('counts jobs, companies, remote share and last-week jobs, ignoring duplicates', async () => {
      const before = StatsOverview.parse(await get('/stats/overview'));

      const company = `Overview Co ${data.tag}`;
      const recent = await data.job({ company, modality: 'REMOTE', publishedAt: new Date() });
      await data.job({
        company,
        modality: 'ONSITE',
        publishedAt: new Date(Date.now() - 10 * DAY_MS),
      });
      await data.job({ company: `Duplicate Co ${data.tag}`, duplicateOfId: recent });

      const after = StatsOverview.parse(await get('/stats/overview'));
      const remoteJobs = await ctx.prisma.job.count({
        where: { duplicateOfId: null, modality: 'REMOTE' },
      });

      expect(after.totalJobs).toBe(before.totalJobs + 2);
      expect(after.totalCompanies).toBe(before.totalCompanies + 1);
      expect(after.jobsLastWeek).toBe(before.jobsLastWeek + 1);
      expect(after.remotePercent).toBe(Math.round((remoteJobs / after.totalJobs) * 1000) / 10);
    });
  });

  describe('GET /stats/by-city', () => {
    it('returns the job count and the top 5 skills of each city, ignoring duplicates', async () => {
      const city = data.city('By City');
      const skill = async (name: string) => ({ skillId: await data.skill(name) });
      const [alpha, bravo, charlie, delta, echo, foxtrot] = await Promise.all([
        skill('Alpha'),
        skill('Bravo'),
        skill('Charlie'),
        skill('Delta'),
        skill('Echo'),
        skill('Foxtrot'),
      ]);

      // Alpha 3, Bravo 2, then Charlie..Foxtrot 1 each (a tie broken by name at the cut).
      const first = await data.job({ city, skills: [alpha, bravo, charlie, delta] });
      await data.job({ city, skills: [alpha, bravo, echo, foxtrot] });
      await data.job({ city, skills: [alpha] });
      await data.job({ city, duplicateOfId: first, skills: [foxtrot, echo] });

      const { items } = ByCityResponse.parse(await get('/stats/by-city'));
      const item = items.find((entry) => entry.city === city);

      expect(item?.count).toBe(3);
      expect(item?.topSkills.map((skill) => [skill.name, skill.count])).toEqual([
        ['Alpha', 3],
        ['Bravo', 2],
        ['Charlie', 1],
        ['Delta', 1],
        ['Echo', 1],
      ]);
      expect(item?.topSkills).toHaveLength(CITY_TOP_SKILLS);
    });

    it('orders cities by job count', async () => {
      const { items } = ByCityResponse.parse(await get('/stats/by-city'));

      for (let index = 1; index < items.length; index++) {
        expect(items[index - 1]!.count).toBeGreaterThanOrEqual(items[index]!.count);
      }
    });
  });

  describe('GET /stats/salaries', () => {
    function find(items: SalaryRange[]): SalaryRange | undefined {
      return items.find((item) => item.seniority === 'INTERN' && item.currency === 'BOB');
    }

    it('aggregates salary ranges per seniority and currency, only for jobs with salary', async () => {
      const base = find(SalariesResponse.parse(await get('/stats/salaries')).items);

      const paid = await data.job({
        seniority: 'INTERN',
        salaryMin: 2000,
        salaryMax: 3000,
        salaryCurrency: 'BOB',
      });
      await data.job({
        seniority: 'INTERN',
        salaryMin: 3000,
        salaryMax: 5000,
        salaryCurrency: 'BOB',
      });
      await data.job({ seniority: 'INTERN' });
      await data.job({
        seniority: 'INTERN',
        salaryMin: 100,
        salaryMax: 99999,
        salaryCurrency: 'BOB',
        duplicateOfId: paid,
      });

      const { items } = SalariesResponse.parse(await get('/stats/salaries'));
      const intern = find(items);

      expect(intern?.count).toBe((base?.count ?? 0) + 2);
      expect(intern?.min).toBe(Math.min(base?.min ?? Infinity, 2000));
      expect(intern?.max).toBe(Math.max(base?.max ?? -Infinity, 5000));
      if (!base) {
        expect(intern).toMatchObject({ avgMin: 2500, avgMax: 4000 });
      }
    });

    it('orders items by seniority, then currency', async () => {
      const { items } = SalariesResponse.parse(await get('/stats/salaries'));
      const order: readonly string[] = Object.values(SENIORITY);
      const keys = items.map((item) => `${order.indexOf(item.seniority)}-${item.currency}`);

      expect(keys).toEqual([...keys].sort());
    });
  });

  describe('GET /stats/companies', () => {
    it('ranks companies by job count, ties by name, ignoring duplicates', async () => {
      const companyA = `TestCo A ${data.tag}`;
      const companyB = `TestCo B ${data.tag}`;
      for (const company of [companyB, companyA]) {
        const first = await data.job({ company });
        await data.job({ company });
        await data.job({ company, duplicateOfId: first });
      }

      const { items } = CompaniesResponse.parse(await get('/stats/companies?limit=50'));
      const indexA = items.findIndex((item) => item.name === companyA);
      const indexB = items.findIndex((item) => item.name === companyB);

      expect(items[indexA]?.count).toBe(2);
      expect(items[indexB]?.count).toBe(2);
      expect(indexA).toBeGreaterThanOrEqual(0);
      expect(indexB).toBe(indexA + 1);
      const sorted = [...items].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
      expect(items).toEqual(sorted);
    });

    it('applies the limit', async () => {
      const { items } = CompaniesResponse.parse(await get('/stats/companies?limit=1'));

      expect(items).toHaveLength(1);
    });
  });

  describe('GET /stats/trends', () => {
    it('returns one point per week (Mondays, UTC) for the default 12 weeks', async () => {
      const { jobs, skills } = TrendsResponse.parse(await get('/stats/trends'));

      expect(jobs).toHaveLength(TRENDS_WEEKS_DEFAULT);
      jobs.forEach((point, index) => {
        expect(new Date(`${point.weekStart}T00:00:00Z`).getUTCDay()).toBe(1);
        if (index > 0) {
          const previous = new Date(`${jobs[index - 1]!.weekStart}T00:00:00Z`).getTime();
          expect(new Date(`${point.weekStart}T00:00:00Z`).getTime() - previous).toBe(WEEK_MS);
        }
      });
      expect(skills.length).toBeLessThanOrEqual(5);
      skills.forEach((skill) => expect(skill.points).toHaveLength(TRENDS_WEEKS_DEFAULT));
    });

    it('counts jobs per week and charts the top skills, ignoring duplicates', async () => {
      const before = TrendsResponse.parse(await get('/stats/trends'));

      // Enough jobs to put this skill above every real skill in the 12-week window.
      const hot = await data.skill('Trending');
      const thisWeek = await data.job({ publishedAt: new Date(), skills: [{ skillId: hot }] });
      for (let i = 0; i < 39; i++) {
        await data.job({
          publishedAt: new Date(Date.now() - 2 * WEEK_MS),
          skills: [{ skillId: hot }],
        });
      }
      await data.job({ duplicateOfId: thisWeek, skills: [{ skillId: hot }] });

      const after = TrendsResponse.parse(await get('/stats/trends'));
      const last = TRENDS_WEEKS_DEFAULT - 1;

      expect(after.jobs[last]!.count).toBe(before.jobs[last]!.count + 1);
      expect(after.jobs[last - 2]!.count).toBe(before.jobs[last - 2]!.count + 39);
      const trending = after.skills[0];
      expect(trending?.slug).toBe(data.skillSlug('Trending'));
      expect(trending?.points[last]?.count).toBe(1);
      expect(trending?.points[last - 2]?.count).toBe(39);
    });

    it('honours the weeks param', async () => {
      const { jobs } = TrendsResponse.parse(await get('/stats/trends?weeks=4'));

      expect(jobs).toHaveLength(4);
    });
  });
});
