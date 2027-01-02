import type { Request, RequestHandler } from 'express';

interface RateLimitOptions {
  windowMs: number;
  max: number;
  key: (req: Request) => string;
}

export function rateLimit({ windowMs, max, key }: RateLimitOptions): RequestHandler {
  const requests = new Map<string, { count: number; resetAt: number }>();
  return (req, res, next) => {
    const now = Date.now();
    if (requests.size > 1000) {
      for (const [id, entry] of requests) {
        if (entry.resetAt <= now) {
          requests.delete(id);
        }
      }
    }
    const id = key(req);
    const current = requests.get(id);
    if (!current || current.resetAt <= now) {
      requests.set(id, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (current.count >= max) {
      res.status(429).json({ error: 'rateLimitExceeded' });
      return;
    }
    current.count += 1;
    next();
  };
}
