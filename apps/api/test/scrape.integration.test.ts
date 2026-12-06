import 'reflect-metadata';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'bun:test';
import { randomUUID } from 'node:crypto';
import type { INestApplicationContext } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  contentHash,
  type FetchListingsOptions,
  type RawJobInput,
  SOURCE_NAME,
  type SourceAdapter,
} from '@radar/scrapers';
import { AppConfig } from '../src/config/app-config';
import { Prisma } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { QUEUE } from '../src/queue/queue.constants';
import { ScrapeModule } from '../src/scrape/scrape.module';
import { ScrapeService } from '../src/scrape/scrape.service';

// Isolated pg-boss schema and a unique source name keep this test away from dev data.
const TEST_QUEUE_SCHEMA = 'pgboss_test';

class FakeSource implements SourceAdapter {
  readonly name = SOURCE_NAME.CSV;

  constructor(
    readonly source: string,
    private readonly titles: Record<string, string>,
  ) {}

  async *fetchListings(_opts?: FetchListingsOptions): AsyncIterable<RawJobInput> {
    for (const [externalId, title] of Object.entries(this.titles)) {
      const payload = { id: externalId, title };
      yield {
        source: this.source,
        externalId,
        url: `https://jobs.test/${externalId}`,
        payload,
        contentHash: contentHash(payload),
        fetchedAt: new Date(),
      };
    }
  }
}

describe('scrape → raw_jobs → queue (integration)', () => {
  let app: INestApplicationContext;
  let prisma: PrismaService;
  let scrape: ScrapeService;
  const source = `test-${randomUUID()}`;

  async function queuedRawJobIds(): Promise<string[]> {
    const rows = await prisma.$queryRaw<Array<{ id: string }>>`
      SELECT data->>'rawJobId' AS id FROM ${Prisma.raw(TEST_QUEUE_SCHEMA)}.job
      WHERE name = ${QUEUE.PROCESS_RAW_JOB} AND state = 'created'`;
    return rows.map((r) => r.id).sort();
  }

  async function rawJobs() {
    return prisma.rawJob.findMany({
      where: { source },
      select: { id: true, externalId: true, contentHash: true, status: true },
      orderBy: { externalId: 'asc' },
    });
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [ScrapeModule] })
      .overrideProvider(AppConfig)
      .useValue(AppConfig.fromEnv().with({ queueSchema: TEST_QUEUE_SCHEMA }))
      .compile();
    app = await moduleRef.init();
    prisma = app.get(PrismaService);
    scrape = app.get(ScrapeService);
  });

  afterEach(async () => {
    await prisma.rawJob.deleteMany({ where: { source } });
    await prisma.$executeRaw`DELETE FROM ${Prisma.raw(TEST_QUEUE_SCHEMA)}.job`;
  });

  afterAll(async () => {
    await app.close();
    const cleanup = new PrismaService(AppConfig.fromEnv());
    await cleanup.$executeRaw`DROP SCHEMA IF EXISTS ${Prisma.raw(TEST_QUEUE_SCHEMA)} CASCADE`;
    await cleanup.$disconnect();
  });

  it('stores every listing once and enqueues each raw job once', async () => {
    const summary = await scrape.runWith(new FakeSource(source, { a: 'Dev A', b: 'Dev B' }));

    expect(summary).toMatchObject({ total: 2, created: 2, updated: 0, unchanged: 0 });
    const rows = await rawJobs();
    expect(rows.map((r) => r.externalId)).toEqual(['a', 'b']);
    expect(rows.every((r) => r.status === 'PENDING')).toBe(true);
    expect(await queuedRawJobIds()).toEqual(rows.map((r) => r.id).sort());
  });

  it('running twice with the same content creates no duplicates', async () => {
    const titles = { a: 'Dev A', b: 'Dev B', c: 'Dev C' };
    await scrape.runWith(new FakeSource(source, titles));
    const before = await rawJobs();

    const second = await scrape.runWith(new FakeSource(source, titles));

    expect(second).toMatchObject({ total: 3, created: 0, updated: 0, unchanged: 3 });
    expect(await rawJobs()).toEqual(before);
    expect(await queuedRawJobIds()).toEqual(before.map((r) => r.id).sort());
  });

  it('marks a changed listing PENDING again without duplicating rows or queued jobs', async () => {
    await scrape.runWith(new FakeSource(source, { a: 'Dev A', b: 'Dev B' }));
    await prisma.rawJob.updateMany({ where: { source }, data: { status: 'DONE' } });
    const before = await rawJobs();

    const summary = await scrape.runWith(new FakeSource(source, { a: 'Dev A', b: 'Senior Dev B' }));

    expect(summary).toMatchObject({ created: 0, updated: 1, unchanged: 1 });
    const after = await rawJobs();
    expect(after.map((r) => r.id)).toEqual(before.map((r) => r.id));
    expect(after.find((r) => r.externalId === 'a')?.status).toBe('DONE');
    const changed = after.find((r) => r.externalId === 'b');
    expect(changed?.status).toBe('PENDING');
    expect(changed?.contentHash).not.toBe(before.find((r) => r.externalId === 'b')?.contentHash);
    // b is still queued from the first run; the "short" policy keeps a single queued job.
    expect(await queuedRawJobIds()).toEqual(before.map((r) => r.id).sort());
  });
});
