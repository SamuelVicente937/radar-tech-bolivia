import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { JobDetail, JobsPage, SimilarJobsResponse } from '@radar/shared';
import request from 'supertest';
import { createTestApp, type TestApp } from './support/test-app';
import { embeddingVector, TestData } from './support/test-data';

const DAY_MS = 24 * 60 * 60 * 1000;

interface JobIds {
  senior: string;
  intern: string;
  old: string;
  duplicate: string;
  noEmbedding: string;
}

describe('GET /jobs', () => {
  let ctx: TestApp;
  let data: TestData;
  let city: string;
  let ids: JobIds;

  function get(path: string) {
    return request(ctx.app.getHttpServer()).get(path);
  }

  function listIds(body: unknown): string[] {
    return JobsPage.parse(body).items.map((item) => item.id);
  }

  beforeAll(async () => {
    ctx = await createTestApp();
    data = new TestData(ctx.prisma);
    city = data.city('Test City');

    const react = await data.skill('React', 'frontend');
    const nest = await data.skill('NestJS', 'backend');
    const now = Date.now();

    const senior = await data.job({
      title: 'Senior React Developer',
      city,
      seniority: 'SENIOR',
      modality: 'REMOTE',
      salaryMin: 9000,
      salaryMax: 12000,
      salaryCurrency: 'BOB',
      summary: 'Build dashboards with React.',
      publishedAt: new Date(now - 1 * DAY_MS),
      skills: [{ skillId: nest, required: false }, { skillId: react }],
      embedding: embeddingVector(0),
    });
    const intern = await data.job({
      title: 'Backend Intern',
      city,
      seniority: 'INTERN',
      modality: 'ONSITE',
      isInternship: true,
      publishedAt: new Date(now - 10 * DAY_MS),
      skills: [{ skillId: nest }],
      embedding: embeddingVector(0, 1, 0.1),
    });
    const old = await data.job({
      title: 'Fullstack Developer',
      city,
      seniority: 'MID',
      modality: 'HYBRID',
      publishedAt: new Date(now - 40 * DAY_MS),
      embedding: embeddingVector(0, 1, 0.5),
    });
    const duplicate = await data.job({
      title: 'Senior React Developer (repost)',
      city,
      seniority: 'SENIOR',
      duplicateOfId: senior,
      embedding: embeddingVector(0),
    });
    const noEmbedding = await data.job({ title: 'No embedding', city: data.city('Other City') });
    ids = { senior, intern, old, duplicate, noEmbedding };
  });

  afterAll(async () => {
    await data.cleanup();
    await ctx.app.close();
  });

  it('lists the jobs of a city newest first, excluding semantic duplicates', async () => {
    const res = await get(`/jobs?city=${encodeURIComponent(city)}`);

    expect(res.status).toBe(200);
    const page = JobsPage.parse(res.body);
    expect(page.items.map((item) => item.id)).toEqual([ids.senior, ids.intern, ids.old]);
    expect(page).toMatchObject({ page: 1, pageSize: 20, total: 3, totalPages: 1 });
  });

  it('returns each item with company, salary and skills (required first)', async () => {
    const res = await get(`/jobs?city=${encodeURIComponent(city)}&seniority=SENIOR`);

    const [item] = JobsPage.parse(res.body).items;
    expect(item).toMatchObject({
      id: ids.senior,
      title: 'Senior React Developer',
      company: `TestCo ${data.tag}`,
      city,
      seniority: 'SENIOR',
      modality: 'REMOTE',
      isInternship: false,
      salary: { min: 9000, max: 12000, currency: 'BOB' },
    });
    expect(item?.skills.map((skill) => [skill.name, skill.required])).toEqual([
      ['React', true],
      ['NestJS', false],
    ]);
  });

  it.each([
    ['skill', () => `skill=${data.skillSlug('React')}`, () => [ids.senior]],
    ['modality', () => 'modality=ONSITE', () => [ids.intern]],
    ['internship', () => 'internship=true', () => [ids.intern]],
    ['q (title, case-insensitive)', () => 'q=fullstack', () => [ids.old]],
    ['q (summary)', () => 'q=dashboards', () => [ids.senior]],
  ])('filters by %s', async (_label, param, expected) => {
    const res = await get(`/jobs?city=${encodeURIComponent(city)}&${param()}`);

    expect(res.status).toBe(200);
    expect(listIds(res.body)).toEqual(expected());
  });

  it('filters by an inclusive from/to date range on publishedAt', async () => {
    const day = (offset: number) =>
      new Date(Date.now() - offset * DAY_MS).toISOString().slice(0, 10);

    const res = await get(`/jobs?city=${encodeURIComponent(city)}&from=${day(20)}&to=${day(5)}`);

    expect(res.status).toBe(200);
    expect(listIds(res.body)).toEqual([ids.intern]);
  });

  it('paginates with page and pageSize', async () => {
    const res = await get(`/jobs?city=${encodeURIComponent(city)}&page=2&pageSize=2`);

    const page = JobsPage.parse(res.body);
    expect(page.items.map((item) => item.id)).toEqual([ids.old]);
    expect(page).toMatchObject({ page: 2, pageSize: 2, total: 3, totalPages: 2 });
  });

  it('rejects invalid query params with 400 and the failing fields', async () => {
    const res = await get('/jobs?pageSize=500&seniority=GURU');

    expect(res.status).toBe(400);
    expect(res.body.issues.map((issue: { path: string }) => issue.path).sort()).toEqual([
      'pageSize',
      'seniority',
    ]);
  });

  describe('GET /jobs/:id', () => {
    it('returns the job detail', async () => {
      const res = await get(`/jobs/${ids.senior}`);

      expect(res.status).toBe(200);
      expect(JobDetail.parse(res.body)).toMatchObject({
        id: ids.senior,
        summary: 'Build dashboards with React.',
        country: 'BO',
        duplicateOfId: null,
      });
      expect(res.body.source).toMatch(/^test-/);
    });

    it('returns 404 for an unknown id', async () => {
      const res = await get('/jobs/does-not-exist');

      expect(res.status).toBe(404);
    });
  });

  describe('GET /jobs/:id/similar', () => {
    it('returns the nearest jobs by embedding, excluding itself and its duplicates', async () => {
      const res = await get(`/jobs/${ids.senior}/similar`);

      expect(res.status).toBe(200);
      const { items } = SimilarJobsResponse.parse(res.body);
      const returned = items.map((item) => item.id);
      expect(returned.slice(0, 2)).toEqual([ids.intern, ids.old]);
      expect(returned).not.toContain(ids.senior);
      expect(returned).not.toContain(ids.duplicate);
      expect(items.length).toBeLessThanOrEqual(5);
      expect(items[0]?.similarity).toBeGreaterThan(items[1]?.similarity ?? 1);
    });

    it('returns an empty list when the job has no embedding', async () => {
      const res = await get(`/jobs/${ids.noEmbedding}/similar`);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ items: [] });
    });

    it('returns 404 for an unknown id', async () => {
      const res = await get('/jobs/does-not-exist/similar');

      expect(res.status).toBe(404);
    });
  });
});
