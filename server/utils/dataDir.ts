/**
 * Where DesignClaw keeps everything on disk (history, screenshots, settings).
 * Default: ~/.designclaw — override with DESIGNCLAW_DATA_DIR.
 */
import { mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

export const DATA_DIR = resolve(process.env.DESIGNCLAW_DATA_DIR || join(homedir(), '.designclaw'));

mkdirSync(DATA_DIR, { recursive: true });

/** Write a file atomically (temp file + rename) so a crash never leaves half a JSON. */
export function writeFileAtomic(path: string, data: string | Buffer, mode?: number): void {
  mkdirSync(dirname(path), { recursive: true });
  const tmp = `${path}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tmp, data, mode !== undefined ? { mode } : undefined);
  renameSync(tmp, path);
}
