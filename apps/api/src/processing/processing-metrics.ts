export const PROCESS_OUTCOME = {
  DONE: 'done',
  FAILED: 'failed',
  MISSING: 'missing',
} as const;

export type ProcessOutcome = (typeof PROCESS_OUTCOME)[keyof typeof PROCESS_OUTCOME];

export interface MetricsSummary {
  processed: number;
  done: number;
  failed: number;
  failureRate: number;
  avgMs: number;
}

/** Running average time per job and failure rate (spec §7.4). */
export class ProcessingMetrics {
  private done = 0;
  private failed = 0;
  private totalMs = 0;

  record(outcome: ProcessOutcome, durationMs: number): void {
    if (outcome === PROCESS_OUTCOME.MISSING) return;
    if (outcome === PROCESS_OUTCOME.DONE) this.done += 1;
    else this.failed += 1;
    this.totalMs += durationMs;
  }

  summary(): MetricsSummary {
    const processed = this.done + this.failed;
    return {
      processed,
      done: this.done,
      failed: this.failed,
      failureRate: processed ? Number((this.failed / processed).toFixed(3)) : 0,
      avgMs: processed ? Math.round(this.totalMs / processed) : 0,
    };
  }
}
