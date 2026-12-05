/**
 * Anthropic API client — uses the Messages endpoint (/v1/messages).
 * Thinking tokens are separate from max_tokens on this endpoint.
 *
 * Works with the official Anthropic API or any Anthropic-compatible endpoint —
 * set ANTHROPIC_BASE_URL to point at a proxy if needed.
 */

import { getApiKey } from './settings.js';

const ANTHROPIC_BASE = process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com/v1';
const MAX_RETRIES = 2;

function log(level: 'info' | 'warn' | 'error', msg: string, data?: Record<string, unknown>) {
  const ts = new Date().toISOString();
  const prefix = `[${ts}] [anthropic] [${level}]`;
  if (data) {
    console[level](`${prefix} ${msg}`, JSON.stringify(data, null, 2));
  } else {
    console[level](`${prefix} ${msg}`);
  }
}

/**
 * Call the Anthropic Messages endpoint with retry logic.
 */
export async function callAnthropic(
  body: Record<string, unknown>,
  retryCount = 0,
): Promise<Response> {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error('No Anthropic API key set. Add one in Settings, or switch to your Claude account.');
  }
  const bodyStr = JSON.stringify(body);
  const bodyMB = (bodyStr.length / 1024 / 1024).toFixed(2);

  log('info', `Request: model=${body.model} stream=${body.stream} payload=${bodyMB}MB max_tokens=${body.max_tokens} retry=${retryCount}`);

  const startMs = Date.now();

  try {
    const response = await fetch(`${ANTHROPIC_BASE}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: bodyStr,
    });
    const elapsed = ((Date.now() - startMs) / 1000).toFixed(1);

    log('info', `Response: status=${response.status} elapsed=${elapsed}s`);

    if (response.status === 429 && retryCount < MAX_RETRIES) {
      const retryAfter = parseInt(response.headers.get('Retry-After') || '5', 10);
      log('warn', `Rate limited (429), retrying in ${retryAfter}s`);
      await new Promise((r) => setTimeout(r, retryAfter * 1000));
      return callAnthropic(body, retryCount + 1);
    }

    if ((response.status === 500 || response.status === 502 || response.status === 503 || response.status === 529) && retryCount < MAX_RETRIES) {
      log('warn', `Upstream error (${response.status}), retrying in 10s`);
      await new Promise((r) => setTimeout(r, 10000));
      return callAnthropic(body, retryCount + 1);
    }

    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      log('error', `API error: status=${response.status}`, { body: errBody.slice(0, 1000) });

      if (response.status === 401 || response.status === 403) {
        log('error', 'Authentication error - the Anthropic API key may be invalid or expired');
      }

      throw new Error(`Anthropic ${response.status}: ${errBody.slice(0, 300)}`);
    }

    return response;
  } catch (error: unknown) {
    const elapsed = ((Date.now() - startMs) / 1000).toFixed(1);
    log('error', `Request failed after ${elapsed}s: ${error instanceof Error ? error.message : 'unknown'}`);
    throw error;
  }
}
