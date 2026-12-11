/**
 * What the generation step can honestly tell the user, worked out from the raw text the
 * model is streaming ("=== FILE: <name> ===" markers) and which of the two calls is running.
 */

export type KitPhase = 'foundation' | 'guide';

const MARKER = /^=== FILE: (.+?) ===[ \t]*$/gm;

/** The stylesheet call writes these two; everything else comes from the second call. */
const FOUNDATION_FILES = ['kit.css', 'components.html'];
/** Usual length of each call's output, in characters (measured on real runs). Only used to scale the bar. */
const TYPICAL_FOUNDATION_CHARS = 42_000;
const TYPICAL_GUIDE_CHARS = 40_000;
/** Share of the bar the first call owns: the two calls take about the same time. */
const FOUNDATION_SHARE = 0.5;
/** The bar only reaches 1 when generation is over. */
const MAX_BEFORE_DONE = 0.97;

export interface FileProgress {
  readonly finished: readonly string[];
  /** The file being written right now, if any. */
  readonly current: string | null;
}

export const isFoundationFile = (name: string): boolean => FOUNDATION_FILES.includes(name);

/** Names of the files started so far, in order, without repeats. */
export function fileMarkers(text: string): string[] {
  const names: string[] = [];
  for (const m of text.matchAll(MARKER)) {
    const name = m[1].trim();
    if (!names.includes(name)) names.push(name);
  }
  return names;
}

/**
 * A file is finished when the next marker appears, or when its call has ended:
 * the stylesheet call ends once the guide call starts, and everything ends with the step.
 */
export function fileProgress(text: string, phase: KitPhase | null, generationDone = false): FileProgress {
  const names = fileMarkers(text);
  if (names.length === 0) return { finished: [], current: null };
  const last = names[names.length - 1];
  // The stylesheet call is over once the guide call runs; the guide call is over with the step.
  const lastEnded = generationDone || (effectivePhase(text, phase) === 'guide' && isFoundationFile(last));
  return lastEnded
    ? { finished: names, current: null }
    : { finished: names.slice(0, -1), current: last };
}

/** Which call is running: what the server said, else what the files written so far show. */
export function effectivePhase(text: string, phase: KitPhase | null): KitPhase {
  if (phase) return phase;
  return fileMarkers(text).some((n) => !isFoundationFile(n)) ? 'guide' : 'foundation';
}

/** Text of the second call: everything from its first file on. */
function guideText(text: string): string {
  let start = -1;
  for (const m of text.matchAll(MARKER)) {
    if (!isFoundationFile(m[1].trim())) { start = m.index ?? -1; break; }
  }
  return start === -1 ? '' : text.slice(start);
}

/**
 * How far along the kit is, from 0 to 1. Based on how much has been written, not on time:
 * each call is measured against the length such a call usually reaches. Counting files alone
 * froze the bar for minutes, because the last file (the guide) is by far the longest.
 * Stays below 1 until generation is done, whatever the model does.
 */
export function generationFraction(text: string, phase: KitPhase | null, generationDone = false): number {
  if (generationDone) return 1;
  const guideStarted = effectivePhase(text, phase) === 'guide';
  const second = guideText(text);
  const firstChars = text.length - second.length;
  // A call that runs past its usual length keeps creeping forward instead of stopping
  const share = (chars: number, typical: number) => (chars <= typical ? (chars / typical) * 0.9 : 0.9 + 0.08 * (1 - typical / chars));

  const first = guideStarted ? 1 : share(firstChars, TYPICAL_FOUNDATION_CHARS);
  const done = guideStarted ? share(second.length, TYPICAL_GUIDE_CHARS) : 0;
  const fraction = FOUNDATION_SHARE * first + (1 - FOUNDATION_SHARE) * done;
  return Math.min(MAX_BEFORE_DONE, Math.max(0, fraction));
}

export const EXPECTED_TIME: Record<'sonnet' | 'opus', string> = {
  sonnet: 'usually about 5 minutes',
  opus: 'usually 10 to 12 minutes',
};

export const PHASE_LABEL: Record<KitPhase, string> = {
  foundation: 'Part 1 of 2: writing the stylesheet',
  guide: 'Part 2 of 2: writing the guide and page sections',
};

const FILE_LABELS: Record<string, string> = {
  'kit.css': 'Stylesheet (kit.css)',
  'components.html': 'Component gallery (components.html)',
  'SKILL.md': 'Guide (SKILL.md)',
};

/** A short, readable name for a kit file. */
export function fileLabel(name: string): string {
  if (FILE_LABELS[name]) return FILE_LABELS[name];
  const section = name.match(/^sections\/(.+)\.html$/);
  return section ? `Section: ${section[1].replace(/-/g, ' ')}` : name;
}

/** "2:05" or "12:40". */
export function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
