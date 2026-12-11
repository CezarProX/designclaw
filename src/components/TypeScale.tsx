import type { ExtractedDesignData, TypeScaleEntry } from '@/types/extraction';
import { useFontLoader, usePrimaryFontStack, resolveFont } from '@/hooks/use-font-loader';

interface TypeScaleProps {
  readonly data: ExtractedDesignData;
}

function parsePx(value: string): number {
  return parseFloat(value) || 0;
}

// ── Semantic labels ──

function getSemanticLabel(size: number): string {
  if (size >= 60) return 'display';
  if (size >= 44) return 'display-sm';
  if (size >= 36) return 'heading-lg';
  if (size >= 28) return 'heading';
  if (size >= 20) return 'subheading';
  if (size >= 16) return 'body-lg';
  if (size >= 14) return 'body';
  return `${Math.round(size)}px`;
}

// ── Scale ratio detection ──

const SCALE_RATIOS: readonly { readonly name: string; readonly ratio: number }[] = [
  { name: 'Minor Second', ratio: 1.067 },
  { name: 'Major Second', ratio: 1.125 },
  { name: 'Minor Third', ratio: 1.2 },
  { name: 'Major Third', ratio: 1.25 },
  { name: 'Perfect Fourth', ratio: 1.333 },
  { name: 'Augmented Fourth', ratio: 1.414 },
  { name: 'Perfect Fifth', ratio: 1.5 },
  { name: 'Golden Ratio', ratio: 1.618 },
];

function detectScaleRatio(
  sizes: readonly number[],
): { readonly name: string; readonly ratio: number; readonly base: number } | null {
  if (sizes.length < 3) return null;
  const sorted = [...sizes].sort((a, b) => a - b);
  const base = sorted[0];
  const ratios: number[] = [];
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i - 1] > 0) ratios.push(sorted[i] / sorted[i - 1]);
  }
  if (ratios.length === 0) return null;
  const avgRatio = ratios.reduce((s, r) => s + r, 0) / ratios.length;
  let closest = SCALE_RATIOS[0];
  let minDiff = Math.abs(avgRatio - closest.ratio);
  for (const sr of SCALE_RATIOS) {
    const diff = Math.abs(avgRatio - sr.ratio);
    if (diff < minDiff) {
      minDiff = diff;
      closest = sr;
    }
  }
  return { name: closest.name, ratio: closest.ratio, base };
}

// ── Font metadata ──

function collectFontMeta(fontName: string, scale: readonly TypeScaleEntry[]) {
  const entries = scale.filter((e) => {
    const family = (e.fontFamily ?? '').replace(/['"]/g, '').split(',')[0].trim().toLowerCase();
    return family === fontName.toLowerCase();
  });
  const pool = entries.length > 0 ? entries : scale;
  const weights = [...new Set(pool.map((e) => e.fontWeight))].sort(
    (a, b) => Number(a) - Number(b),
  );
  const sizes = pool.map((e) => parsePx(e.fontSize)).filter((s) => s > 0);
  const rawLineHeights = [...new Set(pool.map((e) => e.lineHeight).filter((lh) => lh && lh !== 'normal'))];
  // Dedupe to rounded values and keep max 3
  const lineHeights = [...new Set(rawLineHeights.map((lh) => {
    const n = parseFloat(lh);
    return n <= 2 ? lh : `${Math.round(n)}px`;
  }))].slice(0, 3);
  const letterSpacings = [...new Set(pool.map((e) => e.letterSpacing).filter((ls) => ls && ls !== 'normal'))];
  const minSize = sizes.length > 0 ? Math.min(...sizes) : 0;
  const maxSize = sizes.length > 0 ? Math.max(...sizes) : 0;
  return {
    weights,
    sizeRange: minSize > 0 ? `${Math.round(minSize)}–${Math.round(maxSize)}px` : null,
    sizeCount: sizes.length,
    lineHeights,
    letterSpacings,
  };
}

function describeFontUsage(
  _name: string,
  role: string,
  meta: ReturnType<typeof collectFontMeta>,
  totalFonts: number,
): string {
  const isSolo = totalFonts === 1;
  const prefix = isSolo
    ? 'The sole typeface for all UI elements, headings, body text, and interactive components.'
    : role === 'PRIMARY'
      ? 'The primary typeface used for headings and display text.'
      : 'A secondary typeface used for body text and supporting content.';
  const parts: string[] = [prefix];
  if (meta.weights.length >= 3) {
    parts.push(`Used across ${meta.weights.length} weights and ${meta.sizeCount} sizes for a unified tone.`);
  }
  if (meta.letterSpacings.length > 0) {
    const ls = meta.letterSpacings[0];
    if (ls.startsWith('-') || (ls.includes('em') && parseFloat(ls) < 0)) {
      parts.push('Negative letter-spacing gives it a compact, modern feel.');
    }
  }
  return parts.join(' ');
}

export function TypeScale({ data }: TypeScaleProps) {
  useFontLoader(data);
  const { scale, fontFamilies } = data.typography;

  const uniqueScale = scale
    .filter((entry, i, arr) =>
      arr.findIndex((e) => e.fontSize === entry.fontSize && e.fontWeight === entry.fontWeight) === i,
    )
    .sort((a, b) => parsePx(b.fontSize) - parsePx(a.fontSize))
    .slice(0, 9);

  const sizes = uniqueScale.map((e) => parsePx(e.fontSize));
  const scaleInfo = detectScaleRatio(sizes);

  const usedLabels = new Set<string>();
  function getUniqueLabel(size: number): string {
    let label = getSemanticLabel(size);
    if (usedLabels.has(label)) label = `${label}-${Math.round(size)}`;
    usedLabels.add(label);
    return label;
  }

  // Resolve primary font to a CSS stack that works on all platforms
  const primaryFontStack = usePrimaryFontStack(data);

  const fonts = fontFamilies.slice(0, 3).map((f, idx) => {
    const name = f.split(',')[0].replace(/['"]/g, '').trim();
    const fallback = f.split(',').slice(1).map((s) => s.replace(/['"]/g, '').trim()).filter(Boolean);
    const meta = collectFontMeta(name, scale);
    const role = idx === 0 ? 'PRIMARY' : idx === 1 ? 'SECONDARY' : 'ACCENT';
    const description = describeFontUsage(name, role, meta, fontFamilies.length);
    return { name, fallback, meta, role, description };
  });

  return (
    <section className="space-y-10 border-t border-border pt-10">
      <div className="flex items-baseline justify-between">
        <h3 className="text-xs font-semibold uppercase tracking-widest text-foreground">
          Typography
        </h3>
        {scaleInfo && (
          <span className="text-[11px] font-normal tracking-tight text-muted-foreground/80">
            {scaleInfo.name} ({scaleInfo.ratio.toFixed(1)}) from {scaleInfo.base}px
          </span>
        )}
      </div>

      {/* Type specimens — no borders, just breathing room */}
      <div className="space-y-6">
        {uniqueScale.map((entry, idx) => {
          const size = parsePx(entry.fontSize);
          const displaySize = Math.min(size, 48);
          const label = getUniqueLabel(size);
          return (
            <div key={`${entry.element}-${entry.fontSize}-${idx}`} className="space-y-1.5">
              <div className="flex items-baseline justify-between">
                <span className="font-mono text-[11px] text-muted-foreground/80">{label}</span>
                <span className="font-mono text-[11px] text-muted-foreground/80">
                  {entry.fontSize} &middot; {entry.fontWeight} &middot;{' '}
                  {entry.lineHeight && entry.lineHeight !== 'normal' ? entry.lineHeight : '–'}
                </span>
              </div>
              <p
                className="truncate text-foreground"
                style={{
                  fontSize: `${displaySize}px`,
                  fontWeight: entry.fontWeight,
                  lineHeight: entry.lineHeight,
                  fontFamily: resolveFont(entry.fontFamily, primaryFontStack),
                }}
              >
                The quick brown fox jumps
              </p>
            </div>
          );
        })}
      </div>

      {/* Font cards */}
      {fonts.length > 0 && (
        <div className="space-y-6">
          <h3 className="text-xs font-semibold uppercase tracking-widest text-foreground">
            Fonts
          </h3>
          {fonts.map(({ name, fallback, meta, role, description }) => (
            <div key={name} className="space-y-4 rounded-2xl bg-muted/50 p-6">
              <div className="flex items-baseline justify-between">
                <p
                  className="text-2xl font-bold tracking-tight text-foreground"
                  style={{ fontFamily: resolveFont(name) }}
                >
                  {name}
                </p>
                <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground/80">
                  {role}
                </span>
              </div>

              {/* Metadata row */}
              <div className="flex flex-wrap gap-x-6 gap-y-1">
                {meta.weights.length > 0 && (
                  <span className="text-xs text-muted-foreground">
                    <span className="text-muted-foreground/80">Weight </span>
                    <span className="font-medium text-foreground/80">{meta.weights.join(', ')}</span>
                  </span>
                )}
                {meta.sizeRange && (
                  <span className="text-xs text-muted-foreground">
                    <span className="text-muted-foreground/80">Range </span>
                    <span className="font-medium text-foreground/80">{meta.sizeRange}</span>
                  </span>
                )}
                {meta.lineHeights.length > 0 && (
                  <span className="text-xs text-muted-foreground">
                    <span className="text-muted-foreground/80">Leading </span>
                    <span className="font-medium text-foreground/80">{meta.lineHeights.join(', ')}</span>
                  </span>
                )}
                {meta.letterSpacings.length > 0 && (
                  <span className="text-xs text-muted-foreground">
                    <span className="text-muted-foreground/80">Tracking </span>
                    <span className="font-medium text-foreground/80">{meta.letterSpacings[0]}</span>
                  </span>
                )}
                {fallback.length > 0 && (
                  <span className="text-xs text-muted-foreground">
                    <span className="text-muted-foreground/80">Fallback </span>
                    <span className="font-medium text-foreground/80">{fallback.join(', ')}</span>
                  </span>
                )}
              </div>

              <p className="text-[13px] leading-relaxed text-muted-foreground/80">{description}</p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
