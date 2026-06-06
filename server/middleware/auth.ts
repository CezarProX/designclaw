import type { Context, Next } from 'hono';
import { supabase } from '../utils/supabase.js';

export interface AuthUser {
  readonly id: string;
  readonly email: string;
  readonly role: 'user' | 'admin';
  readonly displayName: string;
  readonly avatarUrl: string;
}

// ── Simple in-memory profile cache (TTL 60s) ──

interface CachedProfile {
  readonly role: string;
  readonly display_name: string;
  readonly avatar_url: string;
  readonly cachedAt: number;
}

const profileCache = new Map<string, CachedProfile>();
const CACHE_TTL = 60_000; // 60 seconds

async function getProfile(userId: string): Promise<CachedProfile | null> {
  const cached = profileCache.get(userId);
  if (cached && Date.now() - cached.cachedAt < CACHE_TTL) {
    return cached;
  }

  const { data } = await supabase
    .from('profiles')
    .select('role, display_name, avatar_url')
    .eq('id', userId)
    .single();

  if (data) {
    const entry = { ...data, cachedAt: Date.now() };
    profileCache.set(userId, entry);
    return entry;
  }
  return null;
}

// ── Verified-user cache (avoids repeated Supabase auth.getUser calls) ──

interface VerifiedUser {
  readonly id: string;
  readonly email: string;
  readonly verifiedAt: number;
}

const verifiedUserCache = new Map<string, VerifiedUser>();
const VERIFY_TTL = 30_000; // 30 seconds — re-verify more frequently than profile cache

/**
 * Auth middleware — always verifies JWT signature via Supabase auth.getUser().
 * Caches verified user identity for 30s to reduce round-trips.
 */
export async function authMiddleware(c: Context, next: Next): Promise<Response | void> {
  const authHeader = c.req.header('Authorization');

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return c.json({ error: 'Missing or invalid Authorization header' }, 401);
  }

  const token = authHeader.slice(7);

  let userId: string;
  let userEmail: string;

  // Check if this token was recently verified
  const cached = verifiedUserCache.get(token);
  if (cached && Date.now() - cached.verifiedAt < VERIFY_TTL) {
    userId = cached.id;
    userEmail = cached.email;
  } else {
    // Verify JWT signature + expiry via Supabase
    try {
      const { data: { user }, error } = await supabase.auth.getUser(token);
      if (error || !user) {
        return c.json({ error: 'Invalid or expired token' }, 401);
      }
      userId = user.id;
      userEmail = user.email ?? '';
      verifiedUserCache.set(token, { id: userId, email: userEmail, verifiedAt: Date.now() });
    } catch (err) {
      console.error('[auth] Supabase verification failed:', err instanceof Error ? err.message : err);
      return c.json({ error: 'Authentication service unavailable' }, 503);
    }
  }

  // Cached profile lookup
  const profile = await getProfile(userId);

  const authUser: AuthUser = {
    id: userId,
    email: userEmail,
    role: (profile?.role as 'user' | 'admin') ?? 'user',
    displayName: profile?.display_name ?? '',
    avatarUrl: profile?.avatar_url ?? '',
  };

  c.set('user', authUser);
  c.set('userId', userId);
  await next();
}

/**
 * Requires the authenticated user to have admin role.
 * Must be used AFTER authMiddleware.
 */
export async function adminMiddleware(c: Context, next: Next): Promise<Response | void> {
  const user = c.get('user') as AuthUser | undefined;

  if (!user || user.role !== 'admin') {
    return c.json({ error: 'Forbidden: admin access required' }, 403);
  }

  await next();
}
