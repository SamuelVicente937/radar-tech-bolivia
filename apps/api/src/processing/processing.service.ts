import { Inject, Injectable } from '@nestjs/common';
import type { ExtractedJob } from '@radar/shared';
import {
  EMBEDDING_PROVIDER,
  type EmbeddingProvider,
  LLM_PROVIDER,
  type LlmProvider,
} from '../ai/ai.types';
import { type Logger, LOGGER } from '../logger/logger.module';
import { PrismaService } from '../prisma/prisma.service';
import type { NormalizedSkill } from '../skills/skill-catalog';
import { SkillsService } from '../skills/skills.service';
import { buildJobInput } from './job-input';
import { mergeWithHints } from './job-merge';
import { PROCESS_OUTCOME, type ProcessOutcome } from './processing-metrics';

/** Same company, cosine similarity above this, within DUPLICATE_WINDOW_DAYS → duplicate (spec §7.3). */
export const DUPLICATE_SIMILARITY = 0.95;
export const DUPLICATE_WINDOW_DAYS = 30;
const MAX_ERROR_LENGTH = 2000;

export interface ProcessResult {
  rawJobId: string;
  outcome: ProcessOutcome;
  durationMs: number;
  jobId?: string;
  duplicateOfId?: string | null;
  error?: string;
}

interface Analysis {
  job: ExtractedJob;
  skills: NormalizedSkill[];
  embedding: number[];
  publishedAt: Date | null;
}

const toVectorLiteral = (vector: number[]): string => `[${vector.join(',')}]`;

/** Runs one raw job through the AI pipeline. Idempotent: reprocessing rewrites the same Job row. */
@Injectable()
export class ProcessingService {
  private readonly logger: Logger;

  constructor(
    private readonly prisma: PrismaService,
    private readonly skills: SkillsService,
    @Inject(LLM_PROVIDER) private readonly llm: LlmProvider,
    @Inject(EMBEDDING_PROVIDER) private readonly embedder: EmbeddingProvider,
    @Inject(LOGGER) logger: Logger,
  ) {
    this.logger = logger.child({ component: 'processing' });
  }

  async process(rawJobId: string): Promise<ProcessResult> {
    const startedAt = performance.now();
    const elapsed = () => Math.round(performance.now() - startedAt);

    const raw = await this.prisma.rawJob.findUnique({
      where: { id: rawJobId },
      select: { id: true, source: true, url: true, payload: true },
    });
    if (!raw) {
      this.logger.warn({ jobId: rawJobId }, 'raw job not found, skipping');
      return { rawJobId, outcome: PROCESS_OUTCOME.MISSING, durationMs: elapsed() };
    }

    await this.prisma.rawJob.update({
      where: { id: raw.id },
      data: { status: 'PROCESSING', error: null },
    });
    try {
      const analysis = await this.analyze(raw.source, raw.payload, raw.id);
      const { jobId, duplicateOfId } = await this.persist(raw.id, raw.url, analysis);
      const result = {
        rawJobId,
        outcome: PROCESS_OUTCOME.DONE,
        durationMs: elapsed(),
        jobId,
        duplicateOfId,
      };
      this.logger.info(
        {
          source: raw.source,
          jobId: raw.id,
          durationMs: result.durationMs,
          skills: analysis.skills.length,
          duplicateOfId,
        },
        'raw job processed',
      );
      return result;
    } catch (error: unknown) {
      const message = (error instanceof Error ? error.message : String(error)).slice(
        0,
        MAX_ERROR_LENGTH,
      );
      await this.prisma.rawJob.update({
        where: { id: raw.id },
        data: { status: 'FAILED', error: message },
      });
      const durationMs = elapsed();
      this.logger.warn(
        { source: raw.source, jobId: raw.id, durationMs, error: message },
        'raw job failed',
      );
      return { rawJobId, outcome: PROCESS_OUTCOME.FAILED, durationMs, error: message };
    }
  }

  /** The slow part (LLM + embedding), kept outside any database transaction. */
  private async analyze(source: string, payload: unknown, rawJobId: string): Promise<Analysis> {
    const input = buildJobInput(source, payload);
    const job = mergeWithHints(await this.llm.extractJob(input.text), input.hints);
    const { skills, unmapped } = this.skills.catalog.normalize(job.skills);
    if (unmapped.length > 0)
      this.logger.info({ source, jobId: rawJobId, unmapped }, 'unmapped skills');

    const skillNames = skills.map((s) => this.skills.catalog.get(s.slug)?.name ?? s.slug);
    const embedding = await this.embedder.embed(
      [job.title, job.summary, `Skills: ${skillNames.join(', ')}`].join('\n'),
    );
    return { job, skills, embedding, publishedAt: input.hints.publishedAt ?? null };
  }

  private async persist(rawJobId: string, url: string, a: Analysis) {
    const vector = toVectorLiteral(a.embedding);
    return this.prisma.$transaction(async (tx) => {
      const companyId = a.job.company
        ? (
            await tx.company.upsert({
              where: { name: a.job.company },
              create: { name: a.job.company },
              update: {},
              select: { id: true },
            })
          ).id
        : null;

      const fields = {
        title: a.job.title,
        companyId,
        city: a.job.city,
        seniority: a.job.seniority,
        modality: a.job.modality,
        isInternship: a.job.isInternship,
        salaryMin: a.job.salary.min === null ? null : Math.round(a.job.salary.min),
        salaryMax: a.job.salary.max === null ? null : Math.round(a.job.salary.max),
        salaryCurrency: a.job.salary.currency,
        summary: a.job.summary,
        url,
        publishedAt: a.publishedAt,
      };
      const { id: jobId } = await tx.job.upsert({
        where: { rawJobId },
        create: { rawJobId, ...fields },
        update: fields,
        select: { id: true },
      });

      await tx.jobSkill.deleteMany({ where: { jobId } });
      if (a.skills.length > 0) {
        await tx.jobSkill.createMany({
          data: a.skills.map((s) => ({
            jobId,
            skillId: this.skills.skillId(s.slug),
            required: s.required,
          })),
        });
      }
      await tx.$executeRaw`UPDATE "Job" SET embedding = ${vector}::vector WHERE id = ${jobId}`;

      let duplicateOfId: string | null = null;
      if (companyId) {
        const [match] = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT j.id FROM "Job" j, "Job" me
          WHERE me.id = ${jobId}
            AND j."companyId" = ${companyId}
            AND j.id <> me.id
            AND j."duplicateOfId" IS NULL
            AND j.embedding IS NOT NULL
            AND abs(extract(epoch FROM coalesce(j."publishedAt", j."createdAt") - coalesce(me."publishedAt", me."createdAt")))
                <= ${DUPLICATE_WINDOW_DAYS * 86_400}
            AND (j.embedding <=> me.embedding) < ${1 - DUPLICATE_SIMILARITY}
          ORDER BY coalesce(j."publishedAt", j."createdAt"), j.id
          LIMIT 1`;
        duplicateOfId = match?.id ?? null;
      }
      await tx.job.update({ where: { id: jobId }, data: { duplicateOfId } });
      await tx.rawJob.update({ where: { id: rawJobId }, data: { status: 'DONE', error: null } });
      return { jobId, duplicateOfId };
    });
  }
}
