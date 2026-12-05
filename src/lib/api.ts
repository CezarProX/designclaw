/**
 * Fetch wrapper for the local DesignClaw backend. Always sends JSON headers
 * (the backend rejects non-JSON writes as a cross-site protection).
 */
export async function apiFetch(path: string, options?: RequestInit): Promise<Response> {
  const headers = new Headers(options?.headers);
  headers.set('Content-Type', headers.get('Content-Type') ?? 'application/json');
  return fetch(path, { ...options, headers });
}
