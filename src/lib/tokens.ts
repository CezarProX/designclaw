/**
 * Design tokens as plain CSS variables and as a Tailwind v4 theme, for people who
 * want the colours, fonts and radii in their own project without the whole kit.
 * Pure string work, no dependencies.
 */

export interface Token {
  readonly name: string;
  readonly value: string;
}

/** Every custom property declared in the stylesheet's `:root` blocks, in order, last value winning. */
export function rootTokens(css: string): Token[] {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const found = new Map<string, string>();
  for (const block of clean.matchAll(/:root\s*\{([^{}]*)\}/g)) {
    for (const decl of block[1].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
      found.delete(decl[1]);
      found.set(decl[1], decl[2].trim().replace(/\s+/g, ' '));
    }
  }
  return [...found].map(([name, value]) => ({ name, value }));
}

type Category = 'color' | 'font' | 'radius' | 'shadow' | 'ease';

const COLOR_VALUE = /^(#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|lch\(|oklch\(|lab\(|oklab\(|color\(|white$|black$|transparent$)/i;

function categoryOf(token: Token, byName: ReadonlyMap<string, Token>, depth = 0): Category | null {
  const name = token.name.toLowerCase();
  const value = token.value;
  if (/shadow/.test(name)) return 'shadow';
  if (/ease|easing/.test(name)) return 'ease';
  if (/radius|(^|-)r-|rounded/.test(name)) return 'radius';
  if (/font|family/.test(name) && /[,"']/.test(value)) return 'font';
  if (COLOR_VALUE.test(value)) return 'color';
  // A token that only points at another one is whatever that one is
  const ref = value.match(/^var\(\s*(--[\w-]+)\s*\)$/);
  const target = ref ? byName.get(ref[1]) : undefined;
  if (target && depth < 4) return categoryOf(target, byName, depth + 1) === 'color' ? 'color' : null;
  return null;
}

function themeName(token: Token, category: Category): string {
  const prefix: Record<Category, RegExp> = {
    color: /^(color|colour|clr)-+/,
    font: /^(font-family|font|family)-+/,
    radius: /^(border-radius|radius|rounded|r)-+/,
    shadow: /^(box-shadow|shadow)-+/,
    ease: /^(easing|ease)-+/,
  };
  const base = token.name.replace(/^--/, '').toLowerCase().replace(/-{2,}/g, '-').replace(prefix[category], '').replace(/^-+|-+$/g, '');
  return `--${category}-${base || 'base'}`;
}

function header(source: string, note: string): string {
  return `/* ${source}: design tokens extracted by DesignClaw.\n   ${note} */`;
}

/** The tokens as one `:root` block to paste into any stylesheet. */
export function tokensCss(tokens: readonly Token[], source: string): string {
  const lines = tokens.map((t) => `  ${t.name}: ${t.value};`).join('\n');
  return `${header(source, 'Paste into your global stylesheet and use the variables anywhere.')}\n\n:root {\n${lines}\n}\n`;
}

/**
 * A Tailwind v4 theme. Colours, fonts, radii, shadows and easings become utilities
 * (bg-*, text-*, font-*, rounded-*, shadow-*, ease-*); the original variables stay in
 * `:root`, so values that point at each other keep working and nothing is lost.
 */
export function tailwindTheme(tokens: readonly Token[], source: string): string {
  const byName = new Map(tokens.map((t) => [t.name, t]));
  const used = new Set<string>();
  const theme: string[] = [];
  for (const token of tokens) {
    const category = categoryOf(token, byName);
    if (!category) continue;
    const name = themeName(token, category);
    if (used.has(name)) continue;
    used.add(name);
    theme.push(`  ${name}: var(${token.name});`);
  }
  const root = tokens.map((t) => `  ${t.name}: ${t.value};`).join('\n');
  return `${header(source, 'Tailwind v4: paste into your main CSS file, after @import "tailwindcss".')}\n\n:root {\n${root}\n}\n\n@theme inline {\n${theme.join('\n')}\n}\n`;
}

/** A CSS-safe token name from a human label ("Linear Indigo" → "linear-indigo"). */
export function slugToken(label: string): string {
  return label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'token';
}
