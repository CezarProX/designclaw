import type { Context, Next } from 'hono';

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

/**
 * Simple in-memory rate limiter keyed by user ID (or IP as fallback).
 * Not suitable for multi-instance deployments — use Redis for that.
 */
export function createRateLimiter(opts: {
  readonly windowMs: number;
  readonly max: number;
  readonly keyPrefix?: string;
}) {
  const store = new Map<string, RateLimitEntry>();

  // Sweep expired entries every minute
  setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of store) {
      if (entry.resetAt <= now) store.delete(key);
    }
  }, 60_000);

  return async (c: Context, next: Next) => {
    let userId: string | undefined;
    try { userId = c.get('userId' as never) as string | undefined; } catch { /* not set yet */ }
    const ip = c.req.header('x-forwarded-for')?.split(',')[0]?.trim()
      || c.req.header('x-real-ip')
      || 'unknown';
    const key = `${opts.keyPrefix || ''}:${userId || ip}`;
    const now = Date.now();

    const entry = store.get(key);
    if (entry && entry.resetAt > now) {
      entry.count++;
      if (entry.count > opts.max) {
        c.header('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
        return c.json({ error: 'Too many requests. Please try again later.' }, 429);
      }
    } else {
      store.set(key, { count: 1, resetAt: now + opts.windowMs });
    }

    await next();
  };
}

/** 5 extractions per user per hour */
export const extractionLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  max: 5,
  keyPrefix: 'extract',
});

/** 20 AI generation calls per user per hour (narrative + regenerate) */
export const generationLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  max: 20,
  keyPrefix: 'gen',
});

/** 60 general API calls per user per minute */
export const apiLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 60,
  keyPrefix: 'api',
});
