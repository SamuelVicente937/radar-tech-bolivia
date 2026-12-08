import { describe, expect, it } from 'bun:test';
import { ProcessingMetrics } from './processing-metrics';

describe('ProcessingMetrics', () => {
  it('reports the average time per processed job and the failure rate, ignoring missing jobs', () => {
    const metrics = new ProcessingMetrics();
    metrics.record('done', 1000);
    metrics.record('done', 2000);
    metrics.record('failed', 3000);
    metrics.record('missing', 50);

    expect(metrics.summary()).toEqual({
      processed: 3,
      done: 2,
      failed: 1,
      failureRate: 0.333,
      avgMs: 2000,
    });
  });

  it('reports zeros when nothing was processed', () => {
    expect(new ProcessingMetrics().summary()).toEqual({
      processed: 0,
      done: 0,
      failed: 0,
      failureRate: 0,
      avgMs: 0,
    });
  });
});
