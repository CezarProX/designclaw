/**
 * Local settings chosen in the app's Settings page: which AI backend to use and,
 * optionally, an Anthropic API key. Stored in DATA_DIR/settings.json (mode 600).
 * Values saved here win over environment variables.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA_DIR, writeFileAtomic } from './dataDir.js';

export type AiProvider = 'api' | 'claude-code';

export interface LocalSettings {
  readonly provider?: AiProvider;
  readonly apiKey?: string;
}

const SETTINGS_PATH = join(DATA_DIR, 'settings.json');

export function readSettings(): LocalSettings {
  try {
    return JSON.parse(readFileSync(SETTINGS_PATH, 'utf8')) as LocalSettings;
  } catch {
    return {};
  }
}

export function writeSettings(next: LocalSettings): void {
  writeFileAtomic(SETTINGS_PATH, JSON.stringify(next, null, 2), 0o600);
}

/** The API key in effect: saved in the app, else from the environment. */
export function getApiKey(): string | undefined {
  return readSettings().apiKey || process.env.ANTHROPIC_API_KEY || undefined;
}

/**
 * The backend in effect. Order: saved choice → AI_PROVIDER env →
 * `api` if a key exists, otherwise the local Claude account.
 */
export function getProvider(): AiProvider {
  const saved = readSettings().provider;
  if (saved === 'api' || saved === 'claude-code') return saved;
  const env = process.env.AI_PROVIDER?.trim().toLowerCase();
  if (env === 'api' || env === 'claude-code') return env;
  return getApiKey() ? 'api' : 'claude-code';
}
