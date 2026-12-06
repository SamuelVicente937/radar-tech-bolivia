import { describe, expect, it } from 'bun:test';
import { FakeClock } from './fake-clock.test-helper';
import { RateLimiter } from './rate-limiter';

describe('RateLimiter', () => {
  it('lets the first request through and spaces the next ones by delayMs', async () => {
    const clock = new FakeClock();
    const limiter = new RateLimiter({ delayMs: 2500, clock });

    await limiter.wait('a.com');
    await limiter.wait('a.com');
    await limiter.wait('a.com');

    expect(clock.sleeps).toEqual([2500, 2500]);
  });

  it('does not wait when enough time already passed', async () => {
    const clock = new FakeClock();
    const limiter = new RateLimiter({ delayMs: 2500, clock });

    await limiter.wait('a.com');
    clock.advance(3000);
    await limiter.wait('a.com');

    expect(clock.sleeps).toEqual([]);
  });

  it('tracks each host independently', async () => {
    const clock = new FakeClock();
    const limiter = new RateLimiter({ delayMs: 2500, clock });

    await limiter.wait('a.com');
    await limiter.wait('b.com');

    expect(clock.sleeps).toEqual([]);
  });

  it('applies jitter within ±jitterMs', async () => {
    const clock = new FakeClock();
    const randoms = [0, 1];
    const limiter = new RateLimiter({
      delayMs: 2500,
      jitterMs: 500,
      clock,
      random: () => randoms.shift() ?? 0.5,
    });

    await limiter.wait('a.com'); // reserves 2500 - 500
    await limiter.wait('a.com'); // waits 2000, reserves 2500 + 500
    await limiter.wait('a.com'); // waits 3000

    expect(clock.sleeps).toEqual([2000, 3000]);
  });

  it('queues concurrent callers instead of letting them burst', async () => {
    const clock = new FakeClock();
    const limiter = new RateLimiter({ delayMs: 1000, clock });

    await Promise.all([limiter.wait('a.com'), limiter.wait('a.com'), limiter.wait('a.com')]);

    // First call goes at t=0; the others are scheduled at t=1000 and t=2000.
    expect(clock.wakeTimes).toEqual([1000, 2000]);
  });
});
