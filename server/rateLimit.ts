import type { Request, Response, NextFunction } from 'express';
import type { AuthenticatedRequest } from './auth.ts';

interface RateBucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, RateBucket>();

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  const num = Number(raw);
  return Number.isFinite(num) && num > 0 ? Math.floor(num) : fallback;
}

export function createRateLimiter(options?: { windowMs?: number; maxRequests?: number }) {
  const windowMs = options?.windowMs ?? parsePositiveInt(process.env.RATE_LIMIT_WINDOW_MS, 3_600_000);
  const maxRequests = options?.maxRequests ?? parsePositiveInt(process.env.RATE_LIMIT_MAX_REQUESTS, 60);

  return (req: Request, res: Response, next: NextFunction): void => {
    const authReq = req as AuthenticatedRequest;
    const key = authReq.user?.uid ? `uid:${authReq.user.uid}` : `ip:${req.ip || 'unknown'}`;
    const now = Date.now();
    const existing = buckets.get(key);

    if (!existing || existing.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }

    if (existing.count >= maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: 'rate_limited',
        message: 'Too many requests. Please try again shortly.',
        retryAfterSec,
      });
      return;
    }

    existing.count += 1;
    next();
  };
}
