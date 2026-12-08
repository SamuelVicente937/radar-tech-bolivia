import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { TopSkillsResponse } from '@radar/shared';
import request from 'supertest';
import { createTestApp, type TestApp } from './support/test-app';
import { TestData } from './support/test-data';

const DAY_MS = 24 * 60 * 60 * 1000;

describe('GET /stats/top-skills', () => {
  let ctx: TestApp;
  let data: TestData;
  let city: string;
  let skills: { react: string; nest: string; postgres: string };

  async function topSkills(params: string) {
    const res = await request(ctx.app.getHttpServer()).get(
      `/stats/top-skills?city=${encodeURIComponent(city)}${params ? `&${params}` : ''}`,
    );
    return { status: res.status, body: res.body as unknown };
  }

  function ranking(body: unknown): Array<[string, number]> {
    return TopSkillsResponse.parse(body).items.map((item) => [item.name, item.count]);
  }

  beforeAll(async () => {
    ctx = await createTestApp();
    data = new TestData(ctx.prisma);
    city = data.city('Stats City');

    const react = await data.skill('React', 'frontend');
    const nest = await data.skill('NestJS', 'backend');
    const postgres = await data.skill('PostgreSQL', 'db');
    skills = { react, nest, postgres };
    const now = Date.now();

    const original = await data.job({
      city,
      seniority: 'SENIOR',
      publishedAt: new Date(now - 2 * DAY_MS),
      skills: [{ skillId: react }, { skillId: nest }, { skillId: postgres }],
    });
    await data.job({
      city,
      seniority: 'JUNIOR',
      publishedAt: new Date(now - 3 * DAY_MS),
      skills: [{ skillId: react }, { skillId: nest, required: false }],
    });
    await data.job({
      city,
      seniority: 'JUNIOR',
      publishedAt: new Date(now - 60 * DAY_MS),
      skills: [{ skillId: react }],
    });
    await data.job({ city, seniority: 'MID', publishedAt: new Date(now - 4 * DAY_MS) });
    // A semantic duplicate must not inflate the counts.
    await data.job({
      city,
      seniority: 'SENIOR',
      duplicateOfId: original,
      skills: [{ skillId: react }, { skillId: postgres }],
    });
  });

  afterAll(async () => {
    await data.cleanup();
    await ctx.app.close();
  });

  it('ranks skills by number of jobs, with the share of matching jobs, ignoring duplicates', async () => {
    const { status, body } = await topSkills('');

    expect(status).toBe(200);
    // Compare the raw body: parsing would strip unexpected keys (e.g. internal ids).
    expect(TopSkillsResponse.parse(body).totalJobs).toBe(4);
    expect((body as TopSkillsResponse).items).toEqual([
      { slug: data.skillSlug('React'), name: 'React', category: 'frontend', count: 3, percent: 75 },
      {
        slug: data.skillSlug('NestJS'),
        name: 'NestJS',
        category: 'backend',
        count: 2,
        percent: 50,
      },
      {
        slug: data.skillSlug('PostgreSQL'),
        name: 'PostgreSQL',
        category: 'db',
        count: 1,
        percent: 25,
      },
    ]);
  });

  it('filters by seniority', async () => {
    const { body } = await topSkills('seniority=JUNIOR');

    expect(ranking(body)).toEqual([
      ['React', 2],
      ['NestJS', 1],
    ]);
  });

  it('filters by skill category', async () => {
    const { body } = await topSkills('category=backend');

    expect(ranking(body)).toEqual([['NestJS', 2]]);
    expect(TopSkillsResponse.parse(body).totalJobs).toBe(4);
  });

  it('filters by date range', async () => {
    const day = (offset: number) =>
      new Date(Date.now() - offset * DAY_MS).toISOString().slice(0, 10);

    const { body } = await topSkills(`from=${day(30)}&to=${day(0)}`);

    expect(ranking(body)).toEqual([
      ['NestJS', 2],
      ['React', 2],
      ['PostgreSQL', 1],
    ]);
  });

  it('limits the number of skills returned', async () => {
    const { body } = await topSkills('limit=1');

    expect(ranking(body)).toEqual([['React', 3]]);
  });

  it('breaks ties by skill name before applying the limit', async () => {
    const day = (offset: number) =>
      new Date(Date.now() - offset * DAY_MS).toISOString().slice(0, 10);

    // React and NestJS tie at 2 in this range; React was created first.
    const { body } = await topSkills(`from=${day(30)}&to=${day(0)}&limit=1`);

    expect(ranking(body)).toEqual([['NestJS', 2]]);
  });

  it('rejects an unknown category with 400', async () => {
    const { status } = await topSkills('category=blockchain');

    expect(status).toBe(400);
  });

  it('serves repeated requests from the 60 s cache', async () => {
    const params = 'seniority=SENIOR';
    const first = await topSkills(params);

    await data.job({ city, seniority: 'SENIOR', skills: [{ skillId: skills.react }] });
    const second = await topSkills(params);

    expect(second.body).toEqual(first.body);
    expect(await ctx.prisma.job.count({ where: { city, seniority: 'SENIOR' } })).toBe(3);
  });
});
