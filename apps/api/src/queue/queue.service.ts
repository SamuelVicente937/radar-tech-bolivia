import { Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { PgBoss } from 'pg-boss';
import { AppConfig } from '../config/app-config';
import { type ProcessRawJobPayload, QUEUE } from './queue.constants';
import { ensureQueues } from './queue.setup';

/** pg-boss producer. The worker process (worker.ts) consumes the same queues. */
@Injectable()
export class QueueService implements OnModuleInit, OnModuleDestroy {
  private readonly boss: PgBoss;

  constructor(config: AppConfig) {
    this.boss = new PgBoss({
      connectionString: config.databaseUrl,
      schema: config.queueSchema,
      // A producer-only process does not run maintenance or cron scheduling.
      supervise: false,
      schedule: false,
    });
  }

  async onModuleInit(): Promise<void> {
    await this.boss.start();
    await ensureQueues(this.boss);
  }

  async onModuleDestroy(): Promise<void> {
    await this.boss.stop({ graceful: true });
  }

  /** Returns the job id, or null when the raw job is already waiting in the queue. */
  enqueueRawJob(rawJobId: string): Promise<string | null> {
    const payload: ProcessRawJobPayload = { rawJobId };
    return this.boss.send(QUEUE.PROCESS_RAW_JOB, payload, { singletonKey: rawJobId });
  }
}
