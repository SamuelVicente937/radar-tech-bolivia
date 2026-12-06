import { Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { PgBoss } from 'pg-boss';
import { AppConfig } from '../config/app-config';
import { type ProcessRawJobPayload, QUEUE } from './queue.constants';

/** pg-boss producer. Workers (Phase 3) consume the same queues from another process. */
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
    if (!(await this.boss.getQueue(QUEUE.PROCESS_RAW_JOB))) {
      // "short": at most one queued job per singletonKey, so re-enqueueing a raw job is a no-op.
      await this.boss.createQueue(QUEUE.PROCESS_RAW_JOB, { policy: 'short' });
    }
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
