import type { Request, RequestHandler } from 'express';

export const webSocketRateLimit = {
  windowMs: 60_000,
  max: 30
};

interface RateLimiterOptions {
  windowMs: number;
  max: number;
  now?: () => number;
}

export function createRateLimiter({ windowMs, max, now = Date.now }: RateLimiterOptions) {
  const requests = new Map<string, { count: number; resetAt: number }>();
  return (key: string): boolean => {
    const timestamp = now();
    if (requests.size > 1000) {
      for (const [id, entry] of requests) {
        if (entry.resetAt <= timestamp) {
          requests.delete(id);
        }
      }
    }
    const current = requests.get(key);
    if (!current || current.resetAt <= timestamp) {
      requests.set(key, { count: 1, resetAt: timestamp + windowMs });
      return true;
    }
    if (current.count >= max) {
      return false;
    }
    current.count += 1;
    return true;
  };
}

interface RateLimitOptions extends RateLimiterOptions {
  key: (req: Request) => string;
}

export function rateLimit({ windowMs, max, key, now = Date.now }: RateLimitOptions): RequestHandler {
  const isAllowed = createRateLimiter({ windowMs, max, now });
  return (req, res, next) => {
    if (!isAllowed(key(req))) {
      res.status(429).json({ error: 'rateLimitExceeded' });
      return;
    }
    next();
  };
}
