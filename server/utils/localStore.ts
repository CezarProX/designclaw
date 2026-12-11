/**
 * Local, file-based storage for extractions — replaces the old Supabase tables.
 *
 * Layout (inside DATA_DIR/extractions/<id>/):
 *   record.json   small summary (listed in history)
 *   data.json     heavy fields (SKILL.md, extracted data, CSS, palette…)
 *   regenerations.json
 *   <viewport>.png screenshots
 */
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { DATA_DIR, writeFileAtomic } from './dataDir.js';

const ROOT = join(DATA_DIR, 'extractions');
const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const VIEWPORTS = ['desktopHero', 'desktop', 'tablet', 'mobile'] as const;
export type Viewport = typeof VIEWPORTS[number];

export type ExtractionStatus = 'extracting' | 'generating' | 'done' | 'error';

export interface ExtractionSummary {
  readonly id: string;
  readonly url: string;
  readonly domain: string;
  readonly model: string;
  readonly status: ExtractionStatus;
  readonly error: string | null;
  readonly created_at: string;
  readonly updated_at: string;
  readonly completed_at: string | null;
}

export interface ExtractionData {
  readonly skill_md: string | null;
  readonly extracted_data: unknown;
  readonly detected_patterns: unknown;
  readonly source_css: string | null;
  readonly design_tagline: string | null;
  readonly design_description: string | null;
  readonly enriched_palette: unknown;
  readonly narrative_md: string | null;
  /** Sanitized HTML of the proof sample built from the SKILL.md alone. */
  readonly sample_html: string | null;
  /** The design kit (see DesignKit); null for extractions made before kits existed. */
  readonly kit: unknown;
}

export type ExtractionRecord = ExtractionSummary & ExtractionData;

export interface RegenerationRecord {
  readonly id: string;
  readonly extraction_id: string;
  readonly section: string;
  readonly user_context: string | null;
  readonly result: string;
  readonly model: string;
  readonly created_at: string;
}

const EMPTY_DATA: ExtractionData = {
  skill_md: null,
  extracted_data: null,
  detected_patterns: null,
  source_css: null,
  design_tagline: null,
  design_description: null,
  enriched_palette: null,
  narrative_md: null,
  sample_html: null,
  kit: null,
};

const SUMMARY_KEYS = ['url', 'domain', 'model', 'status', 'error', 'completed_at'] as const;

export function isValidId(id: string): boolean {
  return ID_RE.test(id);
}

function dirFor(id: string): string {
  if (!isValidId(id)) throw new Error('Invalid extraction id');
  return join(ROOT, id);
}

function readJson<T>(path: string): T | null {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as T;
  } catch {
    return null;
  }
}

export function createExtraction(input: { url: string; domain: string; model: string }): ExtractionSummary {
  const now = new Date().toISOString();
  const record: ExtractionSummary = {
    id: randomUUID(),
    url: input.url,
    domain: input.domain,
    model: input.model,
    status: 'extracting',
    error: null,
    created_at: now,
    updated_at: now,
    completed_at: null,
  };
  const dir = dirFor(record.id);
  writeFileAtomic(join(dir, 'record.json'), JSON.stringify(record, null, 2));
  writeFileAtomic(join(dir, 'data.json'), JSON.stringify(EMPTY_DATA));
  return record;
}

export function getSummary(id: string): ExtractionSummary | null {
  if (!isValidId(id)) return null;
  return readJson<ExtractionSummary>(join(dirFor(id), 'record.json'));
}

export function getExtraction(id: string): ExtractionRecord | null {
  const summary = getSummary(id);
  if (!summary) return null;
  const data = readJson<ExtractionData>(join(dirFor(id), 'data.json')) ?? EMPTY_DATA;
  return { ...EMPTY_DATA, ...data, ...summary };
}

/** Merge a patch into an extraction, splitting summary vs heavy fields. */
export function updateExtraction(id: string, patch: Partial<Omit<ExtractionRecord, 'id' | 'created_at'>>): void {
  const current = getExtraction(id);
  if (!current) throw new Error(`Extraction ${id} not found`);
  const merged: ExtractionRecord = { ...current, ...patch, updated_at: new Date().toISOString() };

  const summary: ExtractionSummary = {
    id: merged.id,
    url: merged.url,
    domain: merged.domain,
    model: merged.model,
    status: merged.status,
    error: merged.error,
    created_at: merged.created_at,
    updated_at: merged.updated_at,
    completed_at: merged.completed_at,
  };
  const dir = dirFor(id);
  writeFileAtomic(join(dir, 'record.json'), JSON.stringify(summary, null, 2));

  const touchesData = Object.keys(patch).some((k) => !(SUMMARY_KEYS as readonly string[]).includes(k));
  if (touchesData) {
    const data: ExtractionData = {
      skill_md: merged.skill_md,
      extracted_data: merged.extracted_data,
      detected_patterns: merged.detected_patterns,
      source_css: merged.source_css,
      design_tagline: merged.design_tagline,
      design_description: merged.design_description,
      enriched_palette: merged.enriched_palette,
      narrative_md: merged.narrative_md,
      sample_html: merged.sample_html,
      kit: merged.kit,
    };
    writeFileAtomic(join(dir, 'data.json'), JSON.stringify(data));
  }
}

export function listExtractions(opts: { page: number; limit: number; search?: string }): {
  data: ExtractionSummary[];
  total: number;
} {
  if (!existsSync(ROOT)) return { data: [], total: 0 };
  const needle = opts.search?.toLowerCase();
  const all = readdirSync(ROOT)
    .filter(isValidId)
    .map((id) => readJson<ExtractionSummary>(join(ROOT, id, 'record.json')))
    .filter((r): r is ExtractionSummary => r !== null)
    .filter((r) => !needle || r.domain.toLowerCase().includes(needle))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const start = (opts.page - 1) * opts.limit;
  return { data: all.slice(start, start + opts.limit), total: all.length };
}

export function deleteExtraction(id: string): boolean {
  if (!getSummary(id)) return false;
  rmSync(dirFor(id), { recursive: true, force: true });
  return true;
}

/** Mark extractions left mid-flight by a previous server run as failed. */
export function failStaleExtractions(): number {
  if (!existsSync(ROOT)) return 0;
  let count = 0;
  for (const id of readdirSync(ROOT).filter(isValidId)) {
    const r = getSummary(id);
    if (r && (r.status === 'extracting' || r.status === 'generating')) {
      updateExtraction(id, { status: 'error', error: 'Server restarted during extraction. Please try again.' });
      count++;
    }
  }
  return count;
}

// ── Screenshots ──

export function saveScreenshot(id: string, viewport: Viewport, base64: string): void {
  writeFileAtomic(join(dirFor(id), `${viewport}.png`), Buffer.from(base64, 'base64'));
}

export function screenshotPath(id: string, viewport: string): string | null {
  if (!isValidId(id) || !(VIEWPORTS as readonly string[]).includes(viewport)) return null;
  const path = join(dirFor(id), `${viewport}.png`);
  return existsSync(path) ? path : null;
}

export function listScreenshots(id: string): Viewport[] {
  return VIEWPORTS.filter((v) => screenshotPath(id, v) !== null);
}

export function readScreenshotBase64(id: string, viewport: Viewport): string | null {
  const path = screenshotPath(id, viewport);
  return path ? readFileSync(path).toString('base64') : null;
}

export function screenshotUrl(id: string, viewport: Viewport): string {
  return `/api/screenshots/${id}/${viewport}`;
}

// ── Regenerations ──

export function listRegenerations(id: string): RegenerationRecord[] {
  if (!isValidId(id)) return [];
  return readJson<RegenerationRecord[]>(join(dirFor(id), 'regenerations.json')) ?? [];
}

export function addRegeneration(input: Omit<RegenerationRecord, 'id' | 'created_at'>): void {
  const existing = listRegenerations(input.extraction_id);
  const next: RegenerationRecord[] = [
    { ...input, id: randomUUID(), created_at: new Date().toISOString() },
    ...existing,
  ];
  writeFileAtomic(join(dirFor(input.extraction_id), 'regenerations.json'), JSON.stringify(next));
}
