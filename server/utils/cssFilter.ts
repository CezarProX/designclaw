const DEFAULT_MAX_CSS_LENGTH = 80_000;

const BASE_KEYWORDS = [
  'button',
  'input',
  'textarea',
  'select',
  'label',
  'nav',
  'header',
  'footer',
  'main',
  'section',
  'article',
  'dialog',
  'modal',
  'menu',
  'hero',
  'title',
  'headline',
  'eyebrow',
  'cta',
  'form',
  'field',
  'search',
  'card',
  'tile',
  'panel',
  'grid',
  'carousel',
  'slider',
  'badge',
  'chip',
  'tag',
  'tab',
  'accordion',
  'drawer',
  'sheet',
  'popover',
  'tooltip',
  'banner',
  'promo',
  'feature',
  'pricing',
  'testimonial',
  'gallery',
  'video',
  'image',
  'picture',
  'figure',
  'caption',
  'content',
  'copy',
  'text',
  'mask',
  'gradient',
  'shadow',
  'blur',
  'glass',
  'sticky',
  'scroll',
  'reveal',
  'motion',
  'animate',
  'transition',
];

const GENERIC_TOKENS = new Set([
  'div',
  'span',
  'link',
  'body',
  'html',
  'root',
  'wrap',
  'inner',
  'outer',
  'left',
  'right',
  'top',
  'bottom',
  'title',
  'text',
  'content',
  'main',
]);

export interface CssFilterOptions {
  readonly selectors?: readonly string[];
  readonly classNames?: readonly string[];
  readonly maxLength?: number;
}

function tokenizeSelectorLike(value: string): string[] {
  return value
    .replace(/::?[a-z-]+/gi, ' ')
    .replace(/\[/g, ' ')
    .replace(/\]/g, ' ')
    .replace(/[()#>.,:+~="'*]/g, ' ')
    .split(/\s+/)
    .map((token) => token.trim().toLowerCase())
    .filter((token) => token.length >= 4 && !GENERIC_TOKENS.has(token));
}

function takeLeadingCss(lines: readonly string[], maxLength: number): string {
  const selected: string[] = [];
  let length = 0;

  for (const line of lines) {
    if (length >= maxLength) break;
    selected.push(line);
    length += line.length + 1;
  }

  return selected.join('\n').trim();
}

function buildKeywords(options?: CssFilterOptions): string[] {
  const tokens = new Set<string>(BASE_KEYWORDS);

  for (const value of options?.classNames ?? []) {
    for (const token of tokenizeSelectorLike(value)) {
      tokens.add(token);
    }
  }

  for (const value of options?.selectors ?? []) {
    for (const token of tokenizeSelectorLike(value)) {
      tokens.add(token);
    }
  }

  return [...tokens].sort((a, b) => b.length - a.length).slice(0, 160);
}

function matchesRelevantSelector(trimmed: string, keywords: readonly string[]): boolean {
  if (
    trimmed.startsWith(':root') ||
    trimmed.startsWith('@keyframes') ||
    trimmed.startsWith('@font-face') ||
    trimmed.startsWith('@media') ||
    trimmed.startsWith('@supports') ||
    trimmed.startsWith('@layer') ||
    trimmed.startsWith('@container') ||
    trimmed.includes('--')
  ) {
    return true;
  }

  const lower = trimmed.toLowerCase();

  if (
    /(^|[\s,>])(?:button|input|textarea|select|label|nav|header|footer|main|section|article|dialog|summary|details|video|picture|figure)\b/.test(lower)
  ) {
    return true;
  }

  return keywords.some((keyword) => lower.includes(keyword));
}

/**
 * Filter CSS to keep design-relevant authored styles while staying under a
 * prompt-friendly size budget. The filter is biased toward classes/selectors
 * actually seen in the extracted DOM plus common UI primitives.
 */
export function filterRelevantCSS(
  sheets: readonly string[],
  options?: CssFilterOptions,
): string {
  const combined = sheets.join('\n');
  const lines = combined.split('\n');
  const relevant: string[] = [];
  const keywords = buildKeywords(options);
  const maxLength = options?.maxLength ?? DEFAULT_MAX_CSS_LENGTH;

  let inRelevantBlock = false;
  let braceDepth = 0;
  let currentLength = 0;

  for (const line of lines) {
    if (currentLength > maxLength && braceDepth <= 0) {
      break;
    }

    const trimmed = line.trim();
    if (!trimmed && !inRelevantBlock) continue;

    if (!inRelevantBlock && matchesRelevantSelector(trimmed, keywords)) {
      inRelevantBlock = true;
    }

    if (inRelevantBlock) {
      relevant.push(line);
      currentLength += line.length + 1;
      braceDepth += (line.match(/{/g) || []).length;
      braceDepth -= (line.match(/}/g) || []).length;

      if (braceDepth <= 0) {
        inRelevantBlock = false;
        braceDepth = 0;
      }
    }
  }

  const filtered = relevant.join('\n').trim();

  // Some sites use highly abstracted class names that our selector-biased
  // filter can miss. Fall back to the top of the authored CSS so generation
  // still gets real design tokens instead of an empty context window.
  if (filtered.length < 1200 && combined.trim().length > filtered.length) {
    return takeLeadingCss(lines, maxLength);
  }

  return filtered;
}
