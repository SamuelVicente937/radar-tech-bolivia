import { Injectable } from '@nestjs/common';
import type { RawJobInput } from '@radar/scrapers';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { QueueService } from '../queue/queue.service';

export const INGEST_OUTCOME = {
  CREATED: 'created',
  UPDATED: 'updated',
  UNCHANGED: 'unchanged',
} as const;

export type IngestOutcome = (typeof INGEST_OUTCOME)[keyof typeof INGEST_OUTCOME];

export interface IngestResult {
  rawJobId: string;
  outcome: IngestOutcome;
}

/** Stores raw listings idempotently and enqueues the ones that need (re)processing. */
@Injectable()
export class IngestionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: QueueService,
  ) {}

  async ingest(input: RawJobInput): Promise<IngestResult> {
    const existing = await this.prisma.rawJob.findUnique({
      where: { source_externalId: { source: input.source, externalId: input.externalId } },
      select: { id: true, contentHash: true },
    });

    if (existing && existing.contentHash === input.contentHash) {
      return { rawJobId: existing.id, outcome: INGEST_OUTCOME.UNCHANGED };
    }

    const data = {
      url: input.url,
      payload: input.payload as Prisma.InputJsonValue,
      contentHash: input.contentHash,
      fetchedAt: input.fetchedAt,
    };

    const rawJob = existing
      ? await this.prisma.rawJob.update({
          where: { id: existing.id },
          data: { ...data, status: 'PENDING', error: null },
          select: { id: true },
        })
      : await this.prisma.rawJob.create({
          data: { ...data, source: input.source, externalId: input.externalId },
          select: { id: true },
        });

    await this.queue.enqueueRawJob(rawJob.id);
    return {
      rawJobId: rawJob.id,
      outcome: existing ? INGEST_OUTCOME.UPDATED : INGEST_OUTCOME.CREATED,
    };
  }
}
