import 'reflect-metadata';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'bun:test';
import { randomUUID } from 'node:crypto';
import type { INestApplicationContext } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../src/prisma/prisma.service';
import { type SeedFile, type SeedJob, SEED_FILE_VERSION } from '../src/seed/seed-file';
import { SeedModule } from '../src/seed/seed.module';
import { SeedService } from '../src/seed/seed.service';

const DIMENSIONS = 1024;

function vector(axis: number): number[] {
  const v = new Array<number>(DIMENSIONS).fill(0);
  v[axis] = 0.5;
  v[axis + 1] = -0.25;
  return v;
}

describe('seed export/import (integration)', () => {
  let app: INestApplicationContext;
  let prisma: PrismaService;
  let seed: SeedService;
  // A unique source keeps the test away from dev data and from other runs.
  const source = `seed-test-${randomUUID()}`;
  const company = `Seed Test Co ${randomUUID()}`;

  function seedJob(externalId: string, overrides: Partial<SeedJob> = {}): SeedJob {
    return {
      source,
      externalId,
      url: `https://example.com/seed-test/${externalId}`,
      contentHash: `hash-${externalId}`,
      fetchedAt: '2026-12-15T00:00:00.000Z',
      title: `Dev ${externalId}`,
      company,
      city: 'La Paz',
      country: 'BO',
      seniority: 'MID',
      modality: 'HYBRID',
      isInternship: false,
      salaryMin: 7000,
      salaryMax: 11000,
      salaryCurrency: 'BOB',
      summary: `Summary ${externalId}`,
      publishedAt: '2026-12-01T00:00:00.000Z',
      duplicateOf: null,
      skills: [
        { slug: 'react', required: true },
        { slug: 'docker', required: false },
      ],
      embedding: vector(Number(externalId.replace(/\D/g, '')) || 0),
      ...overrides,
    };
  }

  function file(jobs: SeedJob[]): SeedFile {
    return { version: SEED_FILE_VERSION, generatedAt: '2026-12-18T00:00:00.000Z', jobs };
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [SeedModule] }).compile();
    app = await moduleRef.init();
    prisma = app.get(PrismaService);
    seed = app.get(SeedService);
  });

  afterEach(async () => {
    await prisma.job.deleteMany({ where: { rawJob: { source } } });
    await prisma.rawJob.deleteMany({ where: { source } });
    await prisma.company.deleteMany({ where: { name: company } });
  });

  afterAll(async () => {
    await app.close();
  });

  it('loads processed jobs ready for the API: DONE raw job, company, skills and embedding', async () => {
    const summary = await seed.importJobs(file([seedJob('j1'), seedJob('j2')]));

    expect(summary).toEqual({ jobs: 2, created: 2, updated: 0 });
    const rows = await prisma.job.findMany({
      where: { rawJob: { source } },
      select: {
        title: true,
        city: true,
        seniority: true,
        salaryCurrency: true,
        company: { select: { name: true } },
        rawJob: { select: { status: true, externalId: true, payload: true } },
        skills: { select: { required: true, skill: { select: { slug: true } } } },
      },
      orderBy: { title: 'asc' },
    });
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      title: 'Dev j1',
      city: 'La Paz',
      seniority: 'MID',
      salaryCurrency: 'BOB',
      company: { name: company },
      rawJob: { status: 'DONE', externalId: 'j1' },
    });
    // The raw payload never carries a description (spec §2: no full descriptions).
    expect(rows[0]!.rawJob.payload).not.toHaveProperty('description');
    expect(rows[0]!.skills.map((s) => [s.skill.slug, s.required]).sort()).toEqual([
      ['docker', false],
      ['react', true],
    ]);
    const [withVector] = await prisma.$queryRaw<Array<{ dims: number }>>`
      SELECT vector_dims(j.embedding) AS dims FROM "Job" j
      JOIN "RawJob" r ON r.id = j."rawJobId" WHERE r.source = ${source} LIMIT 1`;
    expect(withVector?.dims).toBe(DIMENSIONS);
  });

  it('is idempotent: seeding twice keeps one row per job and updates changed fields', async () => {
    await seed.importJobs(file([seedJob('j1'), seedJob('j2')]));

    const again = await seed.importJobs(
      file([
        seedJob('j1', { title: 'Dev j1 v2', skills: [{ slug: 'react', required: true }] }),
        seedJob('j2'),
      ]),
    );

    expect(again).toEqual({ jobs: 2, created: 0, updated: 2 });
    expect(await prisma.rawJob.count({ where: { source } })).toBe(2);
    const j1 = await prisma.job.findFirstOrThrow({
      where: { rawJob: { source, externalId: 'j1' } },
      select: { title: true, skills: { select: { skill: { select: { slug: true } } } } },
    });
    expect(j1).toEqual({ title: 'Dev j1 v2', skills: [{ skill: { slug: 'react' } }] });
  });

  it('links duplicates by externalId', async () => {
    await seed.importJobs(file([seedJob('j1'), seedJob('j2', { duplicateOf: 'j1' })]));

    const [original, duplicate] = await Promise.all(
      ['j1', 'j2'].map((externalId) =>
        prisma.job.findFirstOrThrow({
          where: { rawJob: { source, externalId } },
          select: { id: true, duplicateOfId: true },
        }),
      ),
    );
    expect(duplicate!.duplicateOfId).toBe(original!.id);
  });

  it('exports exactly what it imported (round trip), without descriptions', async () => {
    const jobs = [seedJob('j1'), seedJob('j2', { duplicateOf: 'j1', city: null, salaryMin: null })];
    await seed.importJobs(file(jobs));

    const exported = await seed.exportJobs(source);

    expect(exported.version).toBe(SEED_FILE_VERSION);
    expect(exported.jobs).toEqual(jobs);
  });

  it('rejects a skill that is not in the catalog before writing anything', async () => {
    const bad = seedJob('j1', { skills: [{ slug: 'not-a-skill', required: true }] });

    await expect(seed.importJobs(file([seedJob('j0'), bad]))).rejects.toThrow(
      'Seed job j1 uses unknown skill "not-a-skill"',
    );
    expect(await prisma.rawJob.count({ where: { source } })).toBe(0);
  });
});
