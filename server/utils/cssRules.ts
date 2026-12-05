/**
 * Rule-level CSS parsing and selection.
 *
 * Production CSS is usually minified onto a handful of very long lines, so a
 * line-based filter either keeps whole files or nothing. This module splits CSS
 * into real rules (brace-aware, string- and comment-safe), then spends a fixed
 * character budget in priority order: design tokens, fonts, keyframes, and the
 * component rules that actually match the crawled page.
 */

export interface CssBlock {
  /** Selector or at-rule prelude, e.g. `.btn:hover` or `@media (min-width: 768px)` */
  readonly prelude: string;
  /** Declarations for style rules; raw body for leaf at-rules */
  readonly body: string;
  /** Nested rules for grouping at-rules (@media, @supports, @layer, @container) */
  readonly children?: readonly CssBlock[];
}

const GROUPING_AT_RULES = /^@(media|supports|layer|container|document|-moz-document|scope|starting-style)\b/i;

function stripComments(css: string): string {
  let out = '';
  let i = 0;
  let quote: string | null = null;
  while (i < css.length) {
    const ch = css[i];
    if (quote) {
      out += ch;
      if (ch === '\\' && i + 1 < css.length) {
        out += css[i + 1];
        i += 2;
        continue;
      }
      if (ch === quote) quote = null;
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      out += ch;
      i++;
      continue;
    }
    if (ch === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2);
      i = end === -1 ? css.length : end + 2;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

/** Index of the `}` matching the `{` at `open`, or -1. */
function findBlockEnd(css: string, open: number): number {
  let depth = 0;
  let quote: string | null = null;
  for (let i = open; i < css.length; i++) {
    const ch = css[i];
    if (quote) {
      if (ch === '\\') i++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/** Index of the next `{` outside quoted strings (attribute selectors can contain braces). */
function findBlockStart(css: string, from: number): number {
  let quote: string | null = null;
  for (let i = from; i < css.length; i++) {
    const ch = css[i];
    if (quote) {
      if (ch === '\\') i++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '{') return i;
  }
  return -1;
}

function parseBlocks(css: string): CssBlock[] {
  const blocks: CssBlock[] = [];
  let i = 0;
  while (i < css.length) {
    const open = findBlockStart(css, i);
    if (open === -1) break;
    let prelude = css.slice(i, open);
    // Drop statement at-rules (`@import ...;`, `@charset ...;`) that precede the block
    const lastSemi = prelude.lastIndexOf(';');
    if (lastSemi !== -1) prelude = prelude.slice(lastSemi + 1);
    prelude = prelude.trim();
    const close = findBlockEnd(css, open);
    if (close === -1) break;
    const inner = css.slice(open + 1, close);
    if (GROUPING_AT_RULES.test(prelude)) {
      blocks.push({ prelude, body: '', children: parseBlocks(inner) });
    } else if (prelude) {
      blocks.push({ prelude, body: inner.trim() });
    }
    i = close + 1;
  }
  return blocks;
}

export function parseCss(css: string): CssBlock[] {
  return parseBlocks(stripComments(css));
}

// ── Selection ──

export interface CssSelectionOptions {
  /** Class names present in the crawled DOM (unescaped). */
  readonly usedClasses?: Iterable<string>;
  /** Total character budget for the output. */
  readonly maxLength?: number;
}

const DEFAULT_BUDGET = 60_000;
const TOKEN_SHARE = 0.4;
const FONT_FACE_BUDGET = 6_000;
const KEYFRAMES_BUDGET = 8_000;
const MAX_KEYFRAME_CHARS = 1_500;
const MAX_RULE_CHARS = 1_200;

const TOKEN_SELECTOR = /^(:root|html|body|:host|\*|\[data-(theme|mode|color-scheme)[^\]]*\]|\.(dark|light|theme-[\w-]+))(\s*,\s*(:root|html|body|:host|\[data-[^\]]+\]|\.[\w-]+))*$/i;
const BASE_ELEMENTS = /(^|[\s,>+~(])(button|input|textarea|select|label|a|h[1-6]|p|nav|header|footer|main|section|article|dialog|summary|details|blockquote|code|pre|hr|table|th|td|ul|ol|li|img|video|figure|svg)(?=$|[\s,.:#[>+~)])/i;
const STATE_PSEUDO = /:(hover|focus|focus-visible|focus-within|active|checked|disabled)|::?(before|after|placeholder|selection)/i;
const DESIGN_KEYWORDS = /btn|button|card|hero|nav|header|footer|cta|badge|chip|tag|pill|input|field|form|modal|dialog|menu|tab|accordion|tooltip|grid|container|section|title|heading|eyebrow|gradient|glass|shadow|glow|blur|marquee|reveal|fade|slide/i;
const DATA_URI = /url\(\s*(['"]?)data:[^)]*\)/gi;

function customPropertyCount(body: string): number {
  return (body.match(/(^|;)\s*--[\w-]+\s*:/g) || []).length;
}

/** Class names referenced by a selector, with CSS escapes removed. */
export function selectorClasses(prelude: string): string[] {
  const out: string[] = [];
  const re = /\.((?:\\.|[\w-]|[\u0080-\uFFFF])+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(prelude))) out.push(m[1].replace(/\\(.)/g, '$1'));
  return out;
}

function render(block: CssBlock, body = block.body): string {
  return `${block.prelude} { ${body.replace(DATA_URI, 'url(data:…)')} }`;
}

function clip(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 4).trimEnd()} … }`;
}

interface Scored {
  readonly text: string;
  readonly score: number;
  readonly order: number;
  readonly media: string | null;
}

function scoreStyleRule(block: CssBlock, used: ReadonlySet<string>): number {
  const classes = selectorClasses(block.prelude);
  const hits = classes.filter((c) => used.has(c)).length;
  const hasElement = BASE_ELEMENTS.test(block.prelude);
  // Selector is made only of classes the page never uses → dead CSS (e.g. unused utilities)
  if (classes.length > 0 && hits === 0 && used.size > 0) return 0;
  if (classes.length === 0 && !hasElement && !DESIGN_KEYWORDS.test(block.prelude)) return 0;
  let score = 1 + Math.min(hits, 3) * 2;
  if (hasElement) score += 1;
  if (STATE_PSEUDO.test(block.prelude)) score += 3;
  if (DESIGN_KEYWORDS.test(block.prelude)) score += 1;
  if (/gradient|backdrop-filter|box-shadow|transition|transform|animation|clip-path|mask/i.test(block.body)) score += 2;
  return score;
}

/**
 * Select the design-relevant subset of a site's CSS within a character budget.
 */
export function selectDesignCss(sheets: readonly string[], options: CssSelectionOptions = {}): string {
  const budget = options.maxLength ?? DEFAULT_BUDGET;
  const used = new Set(options.usedClasses ?? []);
  const seen = new Set<string>();

  const tokens: string[] = [];
  const fontFaces: string[] = [];
  const keyframes: Array<{ name: string; text: string }> = [];
  const rules: Scored[] = [];
  const animationNames = new Set<string>();
  let order = 0;

  const visit = (block: CssBlock, media: string | null) => {
    if (block.children) {
      const isMedia = /^@media/i.test(block.prelude);
      for (const child of block.children) visit(child, isMedia ? block.prelude : media);
      return;
    }
    const key = `${media ?? ''}|${block.prelude}|${block.body}`;
    if (seen.has(key)) return;
    seen.add(key);

    if (/^@font-face/i.test(block.prelude)) {
      fontFaces.push(render(block));
      return;
    }
    const kf = block.prelude.match(/^@(?:-webkit-)?keyframes\s+(['"]?)([^\s'"]+)\1/i);
    if (kf) {
      if (!/^@-webkit-/i.test(block.prelude)) keyframes.push({ name: kf[2], text: clip(render(block), MAX_KEYFRAME_CHARS) });
      return;
    }
    if (block.prelude.startsWith('@')) return; // @page, @property, @counter-style …

    for (const m of block.body.matchAll(/animation(?:-name)?\s*:\s*([^;]+)/gi)) {
      for (const word of m[1].split(/[\s,]+/)) animationNames.add(word.trim());
    }

    const isTokenRule = TOKEN_SELECTOR.test(block.prelude) || customPropertyCount(block.body) >= 3;
    if (isTokenRule && customPropertyCount(block.body) > 0) {
      const text = render(block);
      tokens.push(media ? `${media} { ${text} }` : text);
      return;
    }

    const score = scoreStyleRule(block, used);
    if (score > 0) rules.push({ text: clip(render(block), MAX_RULE_CHARS), score, order: order++, media });
  };

  for (const sheet of sheets) {
    for (const block of parseCss(sheet)) visit(block, null);
  }

  const out: string[] = [];
  let length = 0;
  const take = (text: string, cap: number): boolean => {
    if (length + text.length + 1 > cap) return false;
    out.push(text);
    length += text.length + 1;
    return true;
  };

  const tokenCap = Math.floor(budget * TOKEN_SHARE);
  if (tokens.length) out.push('/* ── Design tokens ── */');
  for (const t of tokens) {
    const room = tokenCap - length - 1;
    if (room < 200) break;
    take(clip(t, room), tokenCap);
  }

  const fontCap = length + FONT_FACE_BUDGET;
  if (fontFaces.length) out.push('/* ── Font faces ── */');
  for (const f of fontFaces) if (!take(f, fontCap)) break;

  const kfCap = length + KEYFRAMES_BUDGET;
  const sortedKeyframes = [...keyframes].sort((a, b) => Number(animationNames.has(b.name)) - Number(animationNames.has(a.name)));
  if (keyframes.length) out.push('/* ── Keyframes ── */');
  for (const k of sortedKeyframes) if (!take(k.text, kfCap)) break;

  // Highest-signal component rules first, then re-sorted into source order so
  // base rules and their :hover / @media variants stay readable together.
  const chosen: Scored[] = [];
  let ruleLength = length;
  for (const r of [...rules].sort((a, b) => b.score - a.score || a.order - b.order)) {
    const extra = r.text.length + (r.media ? r.media.length + 6 : 1);
    if (ruleLength + extra > budget) continue;
    chosen.push(r);
    ruleLength += extra;
  }
  chosen.sort((a, b) => a.order - b.order);
  if (chosen.length) out.push('/* ── Component & element rules ── */');
  let openMedia: string | null = null;
  for (const r of chosen) {
    if (r.media !== openMedia) {
      if (openMedia) out.push('}');
      if (r.media) out.push(`${r.media} {`);
      openMedia = r.media;
    }
    out.push(r.media ? `  ${r.text}` : r.text);
  }
  if (openMedia) out.push('}');

  return out.join('\n').trim();
}
