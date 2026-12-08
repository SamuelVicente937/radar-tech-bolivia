import type { PgBoss } from 'pg-boss';
import { QUEUE } from './queue.constants';

/** Creates the queues on first use. Shared by the producer (scraper) and the worker. */
export async function ensureQueues(boss: PgBoss): Promise<void> {
  if (!(await boss.getQueue(QUEUE.PROCESS_RAW_JOB))) {
    // "short": at most one queued job per singletonKey, so re-enqueueing a raw job is a no-op.
    await boss.createQueue(QUEUE.PROCESS_RAW_JOB, { policy: 'short' });
  }
}
