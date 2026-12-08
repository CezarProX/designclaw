/**
 * Section blueprints: turn the raw box tree of a real page section into a short,
 * proportion-based layout description the model can compose from.
 *
 * The in-page collector (sectionExtractor.ts) returns geometry; everything here
 * is pure so it can be tested without a browser.
 */

export type BoxKind = 'box' | 'text' | 'media' | 'icon' | 'button' | 'input';

export interface RawBox {
  readonly tag: string;
  readonly kind: BoxKind;
  /** Position relative to the section's top-left corner, px */
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly text?: string;
  readonly fontSize?: number;
  readonly fontWeight?: string;
  readonly fontFamily?: string;
  readonly pad?: readonly [number, number, number, number];
  readonly bg?: string;
  readonly radius?: number;
  readonly border?: boolean;
  readonly shadow?: boolean;
  readonly maxWidth?: number;
  readonly textAlign?: string;
  readonly overlay?: boolean;
  readonly children?: readonly RawBox[];
}

export interface RawBand {
  readonly index: number;
  readonly tag: string;
  readonly top: number;
  readonly height: number;
  readonly width: number;
  readonly bg?: string;
  readonly tree: RawBox;
}

export interface SectionBlueprint {
  readonly index: number;
  readonly top: number;
  readonly height: number;
  readonly isHero: boolean;
  readonly blueprint: string;
}

const MAX_LINES = 26;
const MAX_DEPTH = 5;
/** A subtree this busy with small text is a product mockup drawn in HTML, not page layout. */
const MOCKUP_MIN_NODES = 16;
const MOCKUP_MAX_TEXT_PX = 14.5;

function hasSurface(b: RawBox): boolean {
  return Boolean(b.bg || b.border || b.shadow || (b.radius && b.radius > 0));
}

function addPad(a: RawBox['pad'], b: RawBox['pad']): RawBox['pad'] {
  if (!a) return b;
  if (!b) return a;
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2], a[3] + b[3]];
}

function descendants(b: RawBox): RawBox[] {
  return (b.children ?? []).flatMap((c) => [c, ...descendants(c)]);
}

function isMockup(box: RawBox): boolean {
  const all = descendants(box);
  if (all.length < MOCKUP_MIN_NODES) return false;
  const texts = all.filter((d) => d.kind === 'text');
  if (texts.length < 5 || texts.some((t) => /^h[1-3]$/.test(t.tag))) return false;
  const sizes = texts.map((t) => t.fontSize ?? 16).sort((a, b) => a - b);
  return sizes[Math.floor(sizes.length / 2)] <= MOCKUP_MAX_TEXT_PX;
}

/** Collapse wrappers that only hold one child, drop empty spacers and specks. */
export function simplify(box: RawBox, root: RawBox = box): RawBox | null {
  if (box.kind !== 'box') return box;
  if (box !== root && box.w < root.w * 0.03 && box.h < 40) return null;
  if (box !== root && hasSurface(box) && isMockup(box)) {
    return { ...box, kind: 'media', tag: 'mockup', children: undefined };
  }
  const children = (box.children ?? []).map((c) => simplify(c, root)).filter((c): c is RawBox => c !== null);
  if (children.length === 0) return hasSurface(box) && box.w >= 40 && box.h >= 40 ? { ...box, children: [] } : null;
  if (children.length === 1 && !hasSurface(box)) {
    const only = children[0];
    return {
      ...only,
      x: only.x,
      y: only.y,
      maxWidth: only.maxWidth ?? box.maxWidth,
      pad: only.kind === 'box' ? addPad(box.pad, only.pad) : only.pad,
      textAlign: only.textAlign ?? box.textAlign,
    };
  }
  return { ...box, children };
}

function shape(b: RawBox, depth = 0): string {
  if (b.kind === 'text') return /^h[1-6]$/.test(b.tag) ? b.tag : 't';
  if (b.kind !== 'box') return b.kind;
  if (depth >= 2) return 'box';
  return `box(${(b.children ?? []).map((c) => shape(c, depth + 1)).join(',')})`;
}

type Arrangement =
  | { type: 'stack'; gap: number }
  | { type: 'row'; widths: number[]; gap: number }
  | { type: 'grid'; cols: number; rows: number; gap: number }
  | { type: 'layered' };

function distinct(values: number[], tolerance: number): number[] {
  const out: number[] = [];
  for (const v of [...values].sort((a, b) => a - b)) {
    if (out.length === 0 || v - out[out.length - 1] > tolerance) out.push(v);
  }
  return out;
}

/** Infer how children are arranged from their geometry (CSS can lie; boxes can't). */
export function arrangement(parent: RawBox): Arrangement {
  const kids = (parent.children ?? []).filter((c) => !c.overlay);
  if (kids.length < 2) return { type: 'stack', gap: 0 };
  const cols = distinct(kids.map((k) => k.x), 12);
  const rows = distinct(kids.map((k) => k.y), 12);
  const sorted = [...kids].sort((a, b) => a.y - b.y || a.x - b.x);
  if (cols.length > 1 && rows.length === 1) {
    const byX = [...kids].sort((a, b) => a.x - b.x);
    const overlap = byX.some((k, i) => i > 0 && k.x < byX[i - 1].x + byX[i - 1].w - 12);
    if (overlap) return { type: 'layered' };
    const gap = Math.max(0, Math.round(byX[1].x - (byX[0].x + byX[0].w)));
    return { type: 'row', widths: byX.map((k) => Math.round((k.w / Math.max(parent.w, 1)) * 100)), gap };
  }
  if (cols.length > 1 && rows.length > 1 && kids.length >= cols.length + 1) {
    const firstRow = sorted.filter((k) => Math.abs(k.y - sorted[0].y) <= 12).sort((a, b) => a.x - b.x);
    const gap = firstRow.length > 1 ? Math.max(0, Math.round(firstRow[1].x - (firstRow[0].x + firstRow[0].w))) : 0;
    return { type: 'grid', cols: cols.length, rows: rows.length, gap };
  }
  const gap = Math.max(0, Math.round(sorted[1].y - (sorted[0].y + sorted[0].h)));
  return { type: 'stack', gap };
}

function ratio(w: number, h: number): string {
  if (!w || !h) return '';
  const r = w / h;
  const known: Array<[number, string]> = [[1, '1:1'], [4 / 3, '4:3'], [3 / 2, '3:2'], [16 / 9, '16:9'], [2, '2:1'], [21 / 9, '21:9'], [3 / 4, '3:4'], [9 / 16, '9:16'], [3, '3:1']];
  const best = known.reduce((a, b) => (Math.abs(b[0] - r) < Math.abs(a[0] - r) ? b : a));
  return Math.abs(best[0] - r) / best[0] < 0.12 ? best[1] : `${r.toFixed(2)}:1`;
}

function facts(b: RawBox, bandWidth: number): string[] {
  const out: string[] = [];
  const widthPct = Math.round((b.w / Math.max(bandWidth, 1)) * 100);
  if (b.maxWidth && b.maxWidth < bandWidth) out.push(`max ${Math.round(b.maxWidth)}px`);
  else if (widthPct < 92) out.push(`${widthPct}% wide`);
  if (b.pad && b.pad.some((p) => p >= 8)) {
    const [t, r, bt, l] = b.pad.map((p) => Math.round(p));
    out.push(t === bt && r === l ? `pad ${t}/${r}px` : `pad ${t}/${r}/${bt}/${l}px`);
  }
  if (hasSurface(b)) {
    const s: string[] = [];
    if (b.bg) s.push(`bg ${b.bg}`);
    if (b.radius) s.push(`r${Math.round(b.radius)}`);
    if (b.border) s.push('border');
    if (b.shadow) s.push('shadow');
    out.push(`surface(${s.join(' ')})`);
  }
  if (b.textAlign === 'center') out.push('centered');
  if (b.overlay) out.push('overlay');
  return out;
}

function describe(b: RawBox, bandWidth: number): string {
  if (b.kind === 'text') {
    const sample = (b.text ?? '').replace(/\s+/g, ' ').trim();
    const label = /^h[1-6]$/.test(b.tag) ? b.tag : b.tag === 'a' ? 'link' : 'text';
    const widthPct = Math.round((b.w / Math.max(bandWidth, 1)) * 100);
    const parts = [`${label} ${Math.round(b.fontSize ?? 0)}px/${b.fontWeight ?? '400'}`];
    if (b.textAlign === 'center') parts.push('centered');
    if (/^h[1-6]$/.test(b.tag) && widthPct < 70) parts.push(`${widthPct}% wide`);
    parts.push(`"${sample.length > 42 ? `${sample.slice(0, 40)}…` : sample}"`);
    return parts.join(' ');
  }
  if (b.kind === 'media') {
    const noun = b.tag === 'mockup' ? 'product-UI mockup (built in HTML)' : 'media';
    const parts = [`${noun} ${Math.round((b.w / Math.max(bandWidth, 1)) * 100)}% wide`, ratio(b.w, b.h)];
    if (b.radius) parts.push(`r${Math.round(b.radius)}`);
    if (b.border) parts.push('border');
    if (b.shadow) parts.push('shadow');
    if (b.overlay) parts.push('overlay');
    return parts.filter(Boolean).join(' ');
  }
  if (b.kind === 'icon') return `icon ${Math.round(Math.max(b.w, b.h))}px`;
  if (b.kind === 'button') return `button "${(b.text ?? '').trim().slice(0, 28)}"${b.radius ? ` r${Math.round(b.radius)}` : ''}`;
  if (b.kind === 'input') return 'input';
  const arr = arrangement(b);
  let head: string;
  if (b.kind === 'box' && (b.children ?? []).length === 0) return ['decorative layer', ...facts(b, bandWidth)].join(', ');
  if (arr.type === 'row') {
    const spread = arr.gap > b.w * 0.25;
    head = `row [${arr.widths.map((w) => `${w}%`).join(' | ')}]${spread ? ' space-between' : arr.gap ? ` gap ${arr.gap}px` : ''}`;
  }
  else if (arr.type === 'grid') head = `grid ${arr.cols} cols x ${arr.rows} rows${arr.gap ? ` gap ${arr.gap}px` : ''}`;
  else if (arr.type === 'layered') head = 'layered (children overlap)';
  else head = `stack${arr.gap ? ` gap ${arr.gap}px` : ''}`;
  return [head, ...facts(b, bandWidth)].join(', ');
}

function renderBox(b: RawBox, bandWidth: number, depth: number, lines: string[]): void {
  if (lines.length >= MAX_LINES) return;
  const indent = '  '.repeat(depth);
  const line = `${indent}${describe(b, bandWidth)}`;
  if (lines[lines.length - 1] === line) return; // duplicated nodes (e.g. animated text clones)
  lines.push(line);
  if (b.kind !== 'box' || depth >= MAX_DEPTH) return;
  const kids = [...(b.children ?? [])].sort((a, c) => a.y - c.y || a.x - c.x);
  let i = 0;
  while (i < kids.length) {
    if (lines.length >= MAX_LINES) {
      lines.push(`${indent}  …`);
      return;
    }
    const sig = shape(kids[i]);
    let run = 1;
    while (i + run < kids.length && shape(kids[i + run]) === sig) run++;
    if (run >= 2 && kids[i].kind === 'box') {
      lines.push(`${indent}  ×${run} repeated items, each:`);
      renderBox(kids[i], bandWidth, depth + 2, lines);
    } else if (run >= 3) {
      lines.push(`${indent}  ×${run} ${describe(kids[i], bandWidth)}`);
    } else {
      run = 1;
      renderBox(kids[i], bandWidth, depth + 1, lines);
    }
    i += run;
  }
}

export function renderBlueprint(band: RawBand): string {
  const tree = simplify(band.tree);
  const head = `${band.width}x${Math.round(band.height)}px${band.bg ? `, bg ${band.bg}` : ''}`;
  if (!tree) return head;
  const lines: string[] = [head];
  renderBox(tree, band.width, 1, lines);
  return lines.join('\n');
}

function count(b: RawBox, pred: (x: RawBox) => boolean): number {
  return (pred(b) ? 1 : 0) + (b.children ?? []).reduce((n, c) => n + count(c, pred), 0);
}

/** Layout fingerprint without text, used to avoid sending five near-identical sections. */
function fingerprint(band: RawBand): string {
  return renderBlueprint(band).split('\n').slice(1, 5).map((l) => l.replace(/"[^"]*"/g, '').replace(/\d+/g, '#').trim()).join('|');
}

const MAX_SECTIONS = 6;

/**
 * Pick the hero plus up to five structurally different sections, in page order.
 */
export function selectBands(bands: readonly RawBand[]): RawBand[] {
  const usable = bands.filter((b) => {
    // Short header/nav bands are site chrome; a tall <header> is usually the hero itself
    if (b.height < 240 || b.tag === 'footer' || (/^(header|nav)$/.test(b.tag) && b.height < 400)) return false;
    const texts = count(b.tree, (x) => x.kind === 'text');
    const rich = count(b.tree, (x) => x.kind === 'media' || /^h[1-6]$/.test(x.tag));
    return texts >= 1 && rich >= 1;
  });
  if (usable.length === 0) return [];
  const hero = usable.find((b) => b.top < 600) ?? usable[0];
  const rest = usable.filter((b) => b !== hero);
  const seen = new Set<string>([fingerprint(hero)]);
  const unique: RawBand[] = [];
  const dupes: RawBand[] = [];
  for (const b of rest) {
    const fp = fingerprint(b);
    if (seen.has(fp)) dupes.push(b);
    else {
      seen.add(fp);
      unique.push(b);
    }
  }
  const byRichness = (list: RawBand[]) => [...list].sort((a, b) => count(b.tree, () => true) - count(a.tree, () => true));
  // One repeat is enough to show a layout recurs; more would crowd out the prompt
  const chosen = [...byRichness(unique), ...byRichness(dupes).slice(0, 1)].slice(0, MAX_SECTIONS - 1);
  return [hero, ...chosen].sort((a, b) => a.top - b.top);
}

export function toBlueprints(bands: readonly RawBand[]): SectionBlueprint[] {
  const selected = selectBands(bands);
  const heroIndex = selected.find((b) => b.top < 600)?.index;
  return selected.map((b) => ({
    index: b.index,
    top: Math.round(b.top),
    height: Math.round(b.height),
    isHero: b.index === heroIndex,
    blueprint: renderBlueprint(b),
  }));
}
