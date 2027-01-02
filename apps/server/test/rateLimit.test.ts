import { describe, expect, it } from 'vitest';
import { createRateLimiter } from '../src/http/rateLimit.js';

describe('rate limiter', () => {
  it('limits keys independently and resets after the window', () => {
    let now = 0;
    const isAllowed = createRateLimiter({ windowMs: 1000, max: 2, now: () => now });

    expect(isAllowed('first')).toBe(true);
    expect(isAllowed('first')).toBe(true);
    expect(isAllowed('first')).toBe(false);
    expect(isAllowed('second')).toBe(true);

    now = 1000;
    expect(isAllowed('first')).toBe(true);
  });
});
