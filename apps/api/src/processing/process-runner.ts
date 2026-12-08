import { Inject, Injectable } from '@nestjs/common';
import { type Logger, LOGGER } from '../logger/logger.module';
import { PrismaService } from '../prisma/prisma.service';
import { type MetricsSummary, ProcessingMetrics } from './processing-metrics';
import { ProcessingService } from './processing.service';

export interface ProcessRunOptions {
  /** Reprocess every raw job, not only the ones that are not DONE. */
  all?: boolean;
}

/** `bun run process`: runs the pipeline inline over the backlog and reports the metrics. */
@Injectable()
export class ProcessRunner {
  private readonly logger: Logger;

  constructor(
    private readonly prisma: PrismaService,
    private readonly processing: ProcessingService,
    @Inject(LOGGER) logger: Logger,
  ) {
    this.logger = logger.child({ component: 'process' });
  }

  async run(opts: ProcessRunOptions = {}): Promise<MetricsSummary> {
    const rows = await this.prisma.rawJob.findMany({
      where: opts.all ? {} : { status: { not: 'DONE' } },
      select: { id: true },
      orderBy: { fetchedAt: 'asc' },
    });
    this.logger.info({ pending: rows.length, all: opts.all ?? false }, 'processing started');

    const metrics = new ProcessingMetrics();
    for (const { id } of rows) {
      const result = await this.processing.process(id);
      metrics.record(result.outcome, result.durationMs);
    }

    const summary = metrics.summary();
    this.logger.info(summary, 'processing finished');
    return summary;
  }
}
