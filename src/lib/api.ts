import { supabase } from './supabase';

/**
 * Fetch wrapper that automatically attaches the Supabase auth token.
 * Use this for all API calls instead of bare `fetch()`.
 */
export async function apiFetch(path: string, options?: RequestInit): Promise<Response> {
  const { data: { session } } = await supabase.auth.getSession();

  const headers = new Headers(options?.headers);
  headers.set('Content-Type', headers.get('Content-Type') ?? 'application/json');

  if (session?.access_token) {
    headers.set('Authorization', `Bearer ${session.access_token}`);
  }

  return fetch(path, { ...options, headers });
}
