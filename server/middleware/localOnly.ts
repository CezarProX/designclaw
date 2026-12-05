import type { Context, Next } from 'hono';

/**
 * DesignClaw has no accounts: it is meant to run on your own computer only.
 * This guard keeps other websites and other machines out:
 *  - Host must be localhost (blocks DNS-rebinding attacks)
 *  - state-changing requests must come from an allowed Origin and send JSON
 *    (blocks cross-site form posts, which skip CORS preflight)
 */
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

export function localOnly(allowedOrigins: readonly string[]) {
  const origins = new Set(allowedOrigins);

  return async (c: Context, next: Next) => {
    const host = (c.req.header('host') ?? '').replace(/:\d+$/, '').toLowerCase();
    if (!LOCAL_HOSTS.has(host)) {
      return c.json({ error: 'DesignClaw only accepts requests from this computer.' }, 403);
    }

    const method = c.req.method.toUpperCase();
    if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
      const origin = c.req.header('origin');
      if (origin && !origins.has(origin)) {
        return c.json({ error: 'Cross-origin request blocked.' }, 403);
      }
      const type = c.req.header('content-type') ?? '';
      if (method !== 'DELETE' && !type.includes('application/json')) {
        return c.json({ error: 'Expected a JSON request.' }, 415);
      }
    }

    await next();
  };
}
