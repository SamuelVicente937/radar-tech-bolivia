import type { Clock } from './clock';

/** Clock whose sleep() advances time instantly and records every requested delay. */
export class FakeClock implements Clock {
  readonly sleeps: number[] = [];
  /** Absolute time at which each sleep() would have woken up. */
  readonly wakeTimes: number[] = [];

  constructor(private current = 0) {}

  now(): number {
    return this.current;
  }

  async sleep(ms: number): Promise<void> {
    this.sleeps.push(ms);
    this.wakeTimes.push(this.current + ms);
    this.current += ms;
  }

  advance(ms: number): void {
    this.current += ms;
  }
}
