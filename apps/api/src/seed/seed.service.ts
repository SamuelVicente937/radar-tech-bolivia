import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SkillsService } from '../skills/skills.service';
import { type SeedFile, type SeedJob, SEED_FILE_VERSION, SeedFileSchema } from './seed-file';

export interface SeedImportSummary {
  jobs: number;
  created: number;
  updated: number;
}

/** Seeding ~300 jobs is a few thousand statements; Prisma's 5 s default is too short. */
const IMPORT_TIMEOUT_MS = 120_000;
/** Six decimals keep cosine similarity intact and the seed file small. */
const EMBEDDING_DECIMALS = 6;

const EXPORT_SELECT = {
  id: true,
  title: true,
  city: true,
  country: true,
  seniority: true,
  modality: true,
  isInternship: true,
  salaryMin: true,
  salaryMax: true,
  salaryCurrency: true,
  summary: true,
  url: true,
  publishedAt: true,
  duplicateOfId: true,
  company: { select: { name: true } },
  rawJob: { select: { source: true, externalId: true, contentHash: true, fetchedAt: true } },
  skills: { select: { required: true, skill: { select: { slug: true } } } },
} satisfies Prisma.JobSelect;

type ExportRow = Prisma.JobGetPayload<{ select: typeof EXPORT_SELECT }>;

const toVectorLiteral = (vector: number[]): string => `[${vector.join(',')}]`;

function parseVector(text: string): number[] {
  return (JSON.parse(text) as number[]).map((x) => Number(x.toFixed(EMBEDDING_DECIMALS)));
}

/**
 * Loads already processed jobs (data/seed/jobs.seed.json) so the dashboard works without an
 * LLM or scraping (spec §11), and exports them from a database that ran the real pipeline.
 */
@Injectable()
export class SeedService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly skills: SkillsService,
  ) {}

  /** All or nothing: an invalid file or unknown skill leaves the database untouched. */
  async importJobs(input: unknown): Promise<SeedImportSummary> {
    const file = SeedFileSchema.parse(input);
    for (const job of file.jobs) {
      for (const { slug } of job.skills) {
        if (!this.skills.catalog.get(slug)) {
          throw new Error(`Seed job ${job.externalId} uses unknown skill "${slug}"`);
        }
      }
    }

    return this.prisma.$transaction(
      async (tx) => {
        const summary: SeedImportSummary = { jobs: file.jobs.length, created: 0, updated: 0 };
        const jobIds = new Map<string, string>();
        for (const job of file.jobs) {
          const { jobId, created } = await this.upsertJob(tx, job);
          jobIds.set(`${job.source}\u0000${job.externalId}`, jobId);
          summary[created ? 'created' : 'updated'] += 1;
        }
        // Second pass: the original of a duplicate may come later in the file.
        for (const job of file.jobs) {
          const jobId = jobIds.get(`${job.source}\u0000${job.externalId}`);
          const duplicateOfId = job.duplicateOf
            ? (jobIds.get(`${job.source}\u0000${job.duplicateOf}`) ?? null)
            : null;
          await tx.job.update({ where: { id: jobId }, data: { duplicateOfId } });
        }
        return summary;
      },
      { timeout: IMPORT_TIMEOUT_MS },
    );
  }

  async exportJobs(source: string): Promise<SeedFile> {
    const rows = await this.prisma.job.findMany({
      where: { rawJob: { source } },
      select: EXPORT_SELECT,
      orderBy: { rawJob: { externalId: 'asc' } },
    });
    const vectors = await this.prisma.$queryRaw<Array<{ id: string; embedding: string }>>`
      SELECT j.id, j.embedding::text AS embedding FROM "Job" j
      JOIN "RawJob" r ON r.id = j."rawJobId"
      WHERE r.source = ${source} AND j.embedding IS NOT NULL`;
    const embeddingById = new Map(vectors.map((v) => [v.id, parseVector(v.embedding)]));
    const externalIdById = new Map(rows.map((r) => [r.id, r.rawJob.externalId]));

    const jobs = rows.map((row) => {
      const embedding = embeddingById.get(row.id);
      if (!embedding)
        throw new Error(`Job ${row.rawJob.externalId} has no embedding; process it first`);
      return toSeedJob(row, embedding, externalIdById);
    });
    return SeedFileSchema.parse({
      version: SEED_FILE_VERSION,
      generatedAt: new Date().toISOString(),
      jobs,
    });
  }

  private async upsertJob(
    tx: Prisma.TransactionClient,
    job: SeedJob,
  ): Promise<{ jobId: string; created: boolean }> {
    const existing = await tx.rawJob.findUnique({
      where: { source_externalId: { source: job.source, externalId: job.externalId } },
      select: { id: true },
    });
    // Only listing facts, never the description: the seed lives in a public repository.
    const payload = {
      title: job.title,
      company: job.company,
      city: job.city,
      url: job.url,
      published_at: job.publishedAt,
    };
    const raw = {
      url: job.url,
      payload,
      contentHash: job.contentHash,
      fetchedAt: new Date(job.fetchedAt),
      status: 'DONE' as const,
      error: null,
    };
    const { id: rawJobId } = await tx.rawJob.upsert({
      where: { source_externalId: { source: job.source, externalId: job.externalId } },
      create: { source: job.source, externalId: job.externalId, ...raw },
      update: raw,
      select: { id: true },
    });

    const companyId = job.company
      ? (
          await tx.company.upsert({
            where: { name: job.company },
            create: { name: job.company },
            update: {},
            select: { id: true },
          })
        ).id
      : null;
    const fields = {
      title: job.title,
      companyId,
      city: job.city,
      country: job.country,
      seniority: job.seniority,
      modality: job.modality,
      isInternship: job.isInternship,
      salaryMin: job.salaryMin,
      salaryMax: job.salaryMax,
      salaryCurrency: job.salaryCurrency,
      summary: job.summary,
      url: job.url,
      publishedAt: job.publishedAt ? new Date(job.publishedAt) : null,
    };
    const { id: jobId } = await tx.job.upsert({
      where: { rawJobId },
      create: { rawJobId, ...fields },
      update: fields,
      select: { id: true },
    });

    await tx.jobSkill.deleteMany({ where: { jobId } });
    if (job.skills.length > 0) {
      await tx.jobSkill.createMany({
        data: job.skills.map((s) => ({
          jobId,
          skillId: this.skills.skillId(s.slug),
          required: s.required,
        })),
      });
    }
    const vector = toVectorLiteral(job.embedding);
    await tx.$executeRaw`UPDATE "Job" SET embedding = ${vector}::vector WHERE id = ${jobId}`;
    return { jobId, created: !existing };
  }
}

function toSeedJob(
  row: ExportRow,
  embedding: number[],
  externalIdById: Map<string, string>,
): SeedJob {
  return {
    source: row.rawJob.source,
    externalId: row.rawJob.externalId,
    url: row.url,
    contentHash: row.rawJob.contentHash,
    fetchedAt: row.rawJob.fetchedAt.toISOString(),
    title: row.title,
    company: row.company?.name ?? null,
    city: row.city,
    country: row.country,
    seniority: row.seniority,
    modality: row.modality,
    isInternship: row.isInternship,
    salaryMin: row.salaryMin,
    salaryMax: row.salaryMax,
    salaryCurrency: row.salaryCurrency as SeedJob['salaryCurrency'],
    summary: row.summary,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    duplicateOf: row.duplicateOfId ? (externalIdById.get(row.duplicateOfId) ?? null) : null,
    skills: row.skills
      .map((s) => ({ slug: s.skill.slug, required: s.required }))
      .sort((a, b) => Number(b.required) - Number(a.required) || a.slug.localeCompare(b.slug)),
    embedding,
  };
}
