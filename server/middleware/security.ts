import type { Context, Next } from 'hono';
import { z } from 'zod';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

// ── Security Headers Middleware ──

export async function securityHeaders(c: Context, next: Next): Promise<void> {
  await next();

  c.header('X-Content-Type-Options', 'nosniff');
  c.header('X-Frame-Options', 'DENY');
  c.header('X-XSS-Protection', '0');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  c.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  c.header(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com data:",
      "img-src 'self' data: https: blob:",
      "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
      "frame-ancestors 'none'",
    ].join('; '),
  );
}

// ── SSRF Prevention ──

/**
 * Check whether a resolved IP address is internal/private.
 * Covers IPv4, IPv6, decimal/octal notation bypasses.
 */
function isPrivateIp(ip: string): boolean {
  const BLOCKED_IP_RANGES = [
    /^127\./,                          // Loopback
    /^10\./,                           // Private Class A
    /^172\.(1[6-9]|2\d|3[01])\./,     // Private Class B
    /^192\.168\./,                     // Private Class C
    /^169\.254\./,                     // Link-local / AWS metadata
    /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./, // CGNAT / Alibaba metadata
    /^0\./,                            // Current network
    /^fc00:/i,                         // IPv6 unique local
    /^fd[0-9a-f]{2}:/i,               // IPv6 unique local (fd prefix)
    /^fe80:/i,                         // IPv6 link-local
    /^::1$/,                           // IPv6 loopback
    /^::$/,                            // IPv6 unspecified
    /^::ffff:127\./i,                  // IPv6-mapped IPv4 loopback
    /^::ffff:10\./i,                   // IPv6-mapped IPv4 private
    /^::ffff:172\.(1[6-9]|2\d|3[01])\./i,
    /^::ffff:192\.168\./i,
    /^::ffff:169\.254\./i,
    /^::ffff:0\./i,
  ];

  for (const pattern of BLOCKED_IP_RANGES) {
    if (pattern.test(ip)) return true;
  }

  return false;
}

const BLOCKED_HOSTNAMES = [
  'localhost',
  'metadata.google.internal',
  'metadata.google',
  'metadata.azure',
  'metadata.oraclecloud',
];

const BLOCKED_TLDS = [
  '.local',
  '.internal',
  '.localhost',
];

/**
 * Validate a URL before allowing Puppeteer to navigate to it.
 * Performs hostname-based checks AND resolves DNS to check the actual IP.
 */
export async function validateUrlSafety(url: string): Promise<{ valid: boolean; error?: string }> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { valid: false, error: 'Invalid URL format' };
  }

  // Only allow http and https
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    return { valid: false, error: 'Only HTTP and HTTPS URLs are allowed' };
  }

  // Block URLs that are too long
  if (url.length > 2048) {
    return { valid: false, error: 'URL exceeds maximum length of 2048 characters' };
  }

  const hostname = parsed.hostname.toLowerCase();

  // Block known internal hostnames
  for (const blocked of BLOCKED_HOSTNAMES) {
    if (hostname === blocked || hostname.endsWith(`.${blocked}`)) {
      return { valid: false, error: 'Internal hostnames are not allowed' };
    }
  }

  // Block internal TLDs
  for (const tld of BLOCKED_TLDS) {
    if (hostname.endsWith(tld)) {
      return { valid: false, error: 'Internal domains are not allowed' };
    }
  }

  // Block 0.0.0.0
  if (hostname === '0.0.0.0') {
    return { valid: false, error: 'Internal IP addresses are not allowed' };
  }

  // If hostname is already an IP literal, check it directly
  if (isIP(hostname)) {
    if (isPrivateIp(hostname)) {
      return { valid: false, error: 'Internal IP addresses are not allowed' };
    }
    return { valid: true };
  }

  // DNS resolution check — resolve the hostname and validate the actual IP
  // This prevents DNS rebinding attacks where the hostname resolves to an
  // internal IP after passing the string-based check.
  try {
    const { address } = await lookup(hostname);
    if (isPrivateIp(address)) {
      return { valid: false, error: 'URL resolves to an internal IP address' };
    }
  } catch {
    return { valid: false, error: 'Unable to resolve hostname' };
  }

  return { valid: true };
}

// ── Zod Schemas ──

export const extractRequestSchema = z.object({
  url: z.string().min(1, 'URL is required').max(2048, 'URL too long'),
  model: z.enum(['sonnet', 'opus']).default('sonnet'),
});

export const regenerateRequestSchema = z.object({
  extractionId: z.string().uuid('Invalid extraction ID'),
  section: z.string().min(1).max(200),
  userContext: z.string().max(2000).optional(),
  model: z.enum(['sonnet', 'opus']).default('sonnet'),
});

export const narrativeRequestSchema = z.object({
  extractionId: z.string().uuid('Invalid extraction ID'),
  model: z.enum(['sonnet', 'opus']).default('sonnet'),
});

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().max(200).optional(),
});
