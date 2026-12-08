import 'reflect-metadata';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'bun:test';
import { randomUUID } from 'node:crypto';
import type { INestApplicationContext } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { ExtractedJob } from '@radar/shared';
import { EMBEDDING_PROVIDER, LLM_PROVIDER } from '../src/ai/ai.types';
import { MockEmbeddingProvider, MockLlmProvider } from '../src/ai/mock.providers';
import { AppConfig } from '../src/config/app-config';
import { ConfigModule } from '../src/config/config.module';
import { LoggerModule } from '../src/logger/logger.module';
import { PrismaModule } from '../src/prisma/prisma.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { ProcessingModule } from '../src/processing/processing.module';
import { ProcessingService } from '../src/processing/processing.service';

// A unique source name and company prefix keep this test away from dev data.
const source = `test-${randomUUID()}`;
const companyPrefix = `TestCo ${randomUUID()}`;

let extract: (text: string) => ExtractedJob;

function extraction(overrides: Partial<ExtractedJob> = {}): ExtractedJob {
  return {
    title: 'ignored, the payload title wins',
    company: null,
    city: 'La Paz',
    seniority: 'MID',
    modality: 'ONSITE',
    isInternship: false,
    salary: { min: 7000, max: 9000, currency: 'BOB' },
    skills: [
      { name: 'ReactJS', required: true },
      { name: 'Node.js', required: false },
      { name: 'COBOL-ish', required: true },
    ],
    summary: 'Desarrollo web con React y Node.js.',
    ...overrides,
  };
}

describe('ProcessingService (integration, mock AI)', () => {
  let app: INestApplicationContext;
  let prisma: PrismaService;
  let processing: ProcessingService;

  async function createRaw(title: string, company: string, extra: Record<string, unknown> = {}) {
    return prisma.rawJob.create({
      data: {
        source,
        externalId: randomUUID(),
        url: `https://jobs.test/${randomUUID()}`,
        payload: {
          title,
          company: `${companyPrefix} ${company}`,
          description: `<p>${title}</p>`,
          ...extra,
        },
        contentHash: randomUUID(),
        fetchedAt: new Date(),
      },
      select: { id: true },
    });
  }

  async function jobOf(rawJobId: string) {
    return prisma.job.findUnique({
      where: { rawJobId },
      select: {
        id: true,
        title: true,
        city: true,
        seniority: true,
        modality: true,
        salaryMin: true,
        salaryMax: true,
        salaryCurrency: true,
        summary: true,
        duplicateOfId: true,
        company: { select: { name: true } },
        skills: {
          select: { required: true, skill: { select: { slug: true } } },
          orderBy: { skill: { slug: 'asc' } },
        },
      },
    });
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule, LoggerModule, PrismaModule, ProcessingModule],
    })
      .overrideProvider(AppConfig)
      .useValue(AppConfig.fromEnv().with({ logLevel: 'silent' }))
      .overrideProvider(LLM_PROVIDER)
      .useValue(new MockLlmProvider((text) => extract(text)))
      .overrideProvider(EMBEDDING_PROVIDER)
      .useValue(new MockEmbeddingProvider())
      .compile();
    app = await moduleRef.init();
    prisma = app.get(PrismaService);
    processing = app.get(ProcessingService);
  });

  afterEach(async () => {
    await prisma.job.deleteMany({ where: { rawJob: { source } } });
    await prisma.rawJob.deleteMany({ where: { source } });
    await prisma.company.deleteMany({ where: { name: { startsWith: companyPrefix } } });
  });

  afterAll(async () => {
    await app.close();
  });

  it('stores the extracted job with normalized skills and an embedding, and marks the raw job DONE', async () => {
    extract = () => extraction();
    const raw = await createRaw('Frontend Developer', 'Alpha');

    const result = await processing.process(raw.id);

    expect(result).toMatchObject({ outcome: 'done', duplicateOfId: null });
    expect(await jobOf(raw.id)).toMatchObject({
      title: 'Frontend Developer',
      company: { name: `${companyPrefix} Alpha` },
      city: 'La Paz',
      seniority: 'MID',
      modality: 'ONSITE',
      salaryMin: 7000,
      salaryMax: 9000,
      salaryCurrency: 'BOB',
      summary: 'Desarrollo web con React y Node.js.',
      skills: [
        { required: false, skill: { slug: 'nodejs' } },
        { required: true, skill: { slug: 'react' } },
      ],
    });
    const [vector] = await prisma.$queryRaw<Array<{ dims: number }>>`
      SELECT vector_dims(embedding) AS dims FROM "Job" WHERE "rawJobId" = ${raw.id}`;
    expect(vector?.dims).toBe(1024);
    expect(
      await prisma.rawJob.findUnique({
        where: { id: raw.id },
        select: { status: true, error: true },
      }),
    ).toEqual({
      status: 'DONE',
      error: null,
    });
  });

  it('reprocessing rewrites the same job instead of duplicating it', async () => {
    extract = () => extraction();
    const raw = await createRaw('Frontend Developer', 'Alpha');
    await processing.process(raw.id);
    const first = await jobOf(raw.id);

    extract = () =>
      extraction({ seniority: 'SENIOR', skills: [{ name: 'Vue.js', required: true }] });
    await processing.process(raw.id);

    const second = await jobOf(raw.id);
    expect(second?.id).toBe(first?.id ?? '');
    expect(second?.seniority).toBe('SENIOR');
    expect(second?.skills).toEqual([{ required: true, skill: { slug: 'vue' } }]);
    expect(await prisma.job.count({ where: { rawJobId: raw.id } })).toBe(1);
    expect(await prisma.company.count({ where: { name: `${companyPrefix} Alpha` } })).toBe(1);
  });

  it('marks a near-identical posting of the same company within 30 days as a duplicate', async () => {
    extract = () => extraction();
    const original = await createRaw('Frontend Developer', 'Alpha');
    const repost = await createRaw('Frontend Developer', 'Alpha');
    const otherCompany = await createRaw('Frontend Developer', 'Beta');

    await processing.process(original.id);
    const repostResult = await processing.process(repost.id);
    const otherResult = await processing.process(otherCompany.id);

    const originalJob = await jobOf(original.id);
    expect(repostResult.duplicateOfId).toBe(originalJob?.id ?? '');
    expect((await jobOf(repost.id))?.duplicateOfId).toBe(originalJob?.id ?? '');
    expect(otherResult.duplicateOfId).toBeNull();
    expect(originalJob?.duplicateOfId).toBeNull();

    // Reprocessing the original keeps it canonical (duplicates are never chosen as originals).
    await processing.process(original.id);
    expect((await jobOf(original.id))?.duplicateOfId).toBeNull();
  });

  it('does not mark as duplicate a posting from the same company outside the 30-day window', async () => {
    extract = () => extraction();
    const original = await createRaw('Frontend Developer', 'Alpha');
    const later = await createRaw('Frontend Developer', 'Alpha');
    await processing.process(original.id);
    await prisma.job.update({
      where: { rawJobId: original.id },
      data: { publishedAt: new Date(Date.now() - 31 * 86_400_000) },
    });

    const result = await processing.process(later.id);

    expect(result.duplicateOfId).toBeNull();
  });

  it('marks the raw job FAILED with the error when extraction fails, without creating a job', async () => {
    extract = () => {
      throw new Error('LLM output failed validation after retry: bad seniority');
    };
    const raw = await createRaw('Broken posting', 'Alpha');

    const result = await processing.process(raw.id);

    expect(result).toMatchObject({
      outcome: 'failed',
      error: 'LLM output failed validation after retry: bad seniority',
    });
    expect(
      await prisma.rawJob.findUnique({
        where: { id: raw.id },
        select: { status: true, error: true },
      }),
    ).toEqual({
      status: 'FAILED',
      error: 'LLM output failed validation after retry: bad seniority',
    });
    expect(await jobOf(raw.id)).toBeNull();
  });

  it('skips a raw job that no longer exists', async () => {
    const result = await processing.process('does-not-exist');

    expect(result.outcome).toBe('missing');
  });
});
