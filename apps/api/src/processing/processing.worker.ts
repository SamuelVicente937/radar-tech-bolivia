import {
  Inject,
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { PgBoss } from 'pg-boss';
import { AppConfig } from '../config/app-config';
import { type Logger, LOGGER } from '../logger/logger.module';
import { type ProcessRawJobPayload, QUEUE } from '../queue/queue.constants';
import { ensureQueues } from '../queue/queue.setup';
import { ProcessingMetrics } from './processing-metrics';
import { ProcessingService } from './processing.service';

const SUMMARY_EVERY = 10;

/** Consumes process-raw-job one at a time (a single local GPU) and logs running metrics. */
@Injectable()
export class ProcessingWorker implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly boss: PgBoss;
  private readonly logger: Logger;
  private readonly metrics = new ProcessingMetrics();

  constructor(
    config: AppConfig,
    private readonly processing: ProcessingService,
    @Inject(LOGGER) logger: Logger,
  ) {
    this.logger = logger.child({ component: 'worker' });
    this.boss = new PgBoss({ connectionString: config.databaseUrl, schema: config.queueSchema });
    this.boss.on('error', (error) => this.logger.error({ err: error }, 'pg-boss error'));
  }

  async onApplicationBootstrap(): Promise<void> {
    await this.boss.start();
    await ensureQueues(this.boss);
    await this.boss.work<ProcessRawJobPayload>(
      QUEUE.PROCESS_RAW_JOB,
      { batchSize: 1, localConcurrency: 1 },
      async ([job]) => {
        if (!job) return;
        const result = await this.processing.process(job.data.rawJobId);
        this.metrics.record(result.outcome, result.durationMs);
        if (this.metrics.summary().processed % SUMMARY_EVERY === 0) this.logSummary();
      },
    );
    this.logger.info({ queue: QUEUE.PROCESS_RAW_JOB }, 'worker started');
  }

  async onApplicationShutdown(): Promise<void> {
    await this.boss.stop({ graceful: true });
    this.logSummary();
  }

  private logSummary(): void {
    this.logger.info(this.metrics.summary(), 'processing metrics');
  }
}
