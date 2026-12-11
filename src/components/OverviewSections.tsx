import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { deriveGuidelines } from '@/components/DesignGuidelines';
import { resolveFont } from '@/hooks/use-font-loader';
import { px, clipWords } from '@/lib/text';
import type { DetectedPatterns, EnrichedColor, EnrichedPalette, ExtractedDesignData, TypeScaleEntry } from '@/types/extraction';

/* The overview's reference sections. Each one shows the thing itself, large and flat,
   with its name and values underneath: no cards around cards. */

// ── Colours ──────────────────────────────────────────────────────────────────

function toHex(color: string): string {
  if (!color.startsWith('rgb')) return color;
  const parts = color.match(/[\d.]+/g);
  if (!parts || parts.length < 3) return color;
  const [r, g, b] = parts.map(Number);
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

function Swatch({ color }: { readonly color: EnrichedColor }) {
  const hex = toHex(color.hex);
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(hex);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      setCopied(false);
    }
  };
  return (
    <button type="button" onClick={copy} className="rs-color" title={`Copy ${hex}`}>
      <span className="rs-color-block" style={{ backgroundColor: hex }}>
        <span className="rs-color-copied" data-on={copied || undefined}>Copied</span>
      </span>
      <span className="rs-color-name">{color.name}</span>
      <span className="rs-color-hex">{hex.toUpperCase()}</span>
      {color.description && <span className="rs-color-role">{color.description}</span>}
    </button>
  );
}

function groupsOf(data: ExtractedDesignData, palette: EnrichedPalette | null): Array<{ label: string; colors: readonly EnrichedColor[] }> {
  const named = palette && palette.brand.length + palette.accent.length + palette.neutrals.length > 0;
  if (named) {
    return [
      { label: 'Brand', colors: palette.brand },
      { label: 'Accent', colors: palette.accent },
      { label: 'Neutrals', colors: palette.neutrals },
    ].filter((g) => g.colors.length > 0);
  }
  const plain = (list: readonly string[]): EnrichedColor[] => list.slice(0, 6).map((c) => ({ hex: toHex(c), name: toHex(c).toUpperCase(), description: '' }));
  return [
    { label: 'Accent', colors: plain(data.colors.accents) },
    { label: 'Backgrounds', colors: plain(data.colors.backgrounds) },
    { label: 'Lines', colors: plain(data.colors.borders) },
  ].filter((g) => g.colors.length > 0);
}

export function PaletteSection({ data, palette }: { readonly data: ExtractedDesignData; readonly palette: EnrichedPalette | null }) {
  const groups = groupsOf(data, palette);
  const all = groups.flatMap((g) => g.colors);
  if (all.length === 0) return null;
  return (
    <div className="rs-palette">
      {/* The whole palette as one strip: how the colours sit next to each other */}
      <div className="rs-spectrum" aria-hidden="true">
        {all.map((c, i) => <span key={`${c.hex}-${i}`} style={{ backgroundColor: toHex(c.hex) }} />)}
      </div>
      {groups.map((group) => (
        <div key={group.label} className="rs-color-group">
          <p className="rs-label">{group.label}</p>
          <div className="rs-colors">
            {group.colors.map((c, i) => <Swatch key={`${c.hex}-${i}`} color={c} />)}
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Typography ───────────────────────────────────────────────────────────────

const INITIAL_ROWS = 6;

function roleOf(entry: TypeScaleEntry): string {
  const size = px(entry.fontSize);
  if (size >= 56) return 'display';
  if (size >= 30) return 'heading';
  if (size >= 20) return 'subheading';
  if (size >= 15) return 'body';
  return 'caption';
}

function familyName(stack: string): string {
  const first = stack.split(',')[0].replace(/['"]/g, '').trim();
  return /^(-apple-system|system-ui|BlinkMacSystemFont)$/i.test(first) ? 'System font' : first;
}

function fontStack(stack: string | undefined, fallback: string): string {
  if (!stack) return fallback;
  return `${resolveFont(stack.split(',')[0].replace(/['"]/g, '').trim(), stack)}, system-ui, sans-serif`;
}

export function TypeSection({ data }: { readonly data: ExtractedDesignData }) {
  const [showAll, setShowAll] = useState(false);
  const { scale, fontFamilies, substitutes } = data.typography;
  const primary = fontStack(fontFamilies[0], 'system-ui, sans-serif');

  const seen = new Set<string>();
  const rows = [...scale]
    .sort((a, b) => px(b.fontSize) - px(a.fontSize))
    .filter((e) => {
      const key = `${Math.round(px(e.fontSize))}|${e.fontWeight}`;
      if (seen.has(key) || px(e.fontSize) < 11) return false;
      seen.add(key);
      return true;
    });
  const shown = showAll ? rows : rows.slice(0, INITIAL_ROWS);

  const families = fontFamilies.slice(0, 3).map((stack, i) => {
    const name = familyName(stack);
    const uses = scale.filter((e) => (e.fontFamily ?? fontFamilies[0] ?? '').includes(stack.split(',')[0].replace(/['"]/g, '').trim()));
    const weights = [...new Set(uses.map((e) => e.fontWeight))].sort();
    const sizes = uses.map((e) => px(e.fontSize)).filter(Boolean);
    const substitute = substitutes?.find((s) => s.original === name);
    return { stack, name, role: i === 0 ? 'Primary' : i === 1 ? 'Secondary' : 'Also used', weights, sizes, substitute };
  });

  if (rows.length === 0 && families.length === 0) return null;

  return (
    <div className="rs-type">
      {families.length > 0 && (
        <div className="rs-fonts">
          {families.map((f) => (
            <div key={f.stack} className="rs-font">
              <span className="rs-font-aa" style={{ fontFamily: fontStack(f.stack, primary) }}>Aa</span>
              <div className="min-w-0">
                <p className="rs-label">{f.role}</p>
                <p className="rs-font-name" style={{ fontFamily: fontStack(f.stack, primary) }}>{f.name}</p>
                <p className="rs-font-meta">
                  {f.weights.length > 0 && <span>Weights {f.weights.join(', ')}</span>}
                  {f.sizes.length > 0 && <span>{Math.round(Math.min(...f.sizes))} to {Math.round(Math.max(...f.sizes))}px</span>}
                </p>
                {f.substitute && (
                  <p className="rs-font-swap">
                    {f.substitute.family === f.name ? 'Free on Google Fonts.' : `Closest free match: ${f.substitute.family}${f.substitute.onGoogleFonts ? ' (Google Fonts)' : ''}.`}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {rows.length > 0 && (
        <div className="rs-scale">
          {shown.map((entry, i) => (
            <div key={`${entry.fontSize}-${entry.fontWeight}-${i}`} className="rs-scale-row">
              <div className="rs-scale-meta">
                <span>{roleOf(entry)}</span>
                <span>{Math.round(px(entry.fontSize))}px · {entry.fontWeight} · {entry.lineHeight === 'normal' ? 'auto' : `${Math.round(px(entry.lineHeight))}px`}</span>
              </div>
              <p
                className="rs-scale-text"
                style={{
                  fontSize: Math.min(px(entry.fontSize), 60),
                  fontWeight: entry.fontWeight,
                  letterSpacing: entry.letterSpacing !== 'normal' && px(entry.fontSize) <= 60 ? entry.letterSpacing : undefined,
                  fontFamily: fontStack(entry.fontFamily, primary),
                }}
              >
                {clipWords(entry.sampleText?.trim() || 'The quick brown fox jumps', 64)}
              </p>
            </div>
          ))}
          {rows.length > INITIAL_ROWS && (
            <button type="button" onClick={() => setShowAll((v) => !v)} className="rs-scale-more">
              {showAll ? 'Show fewer' : `Show all ${rows.length} sizes`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ── Spacing and shape ────────────────────────────────────────────────────────

const first = (value: string | undefined): string => (value ?? '').trim().split(/\s+/)[0] ?? '';

export function ShapeSection({ data }: { readonly data: ExtractedDesignData }) {
  const { spacing, radii, shadows } = data;

  const corners = [
    { label: 'Buttons', value: radii.buttonRadius },
    { label: 'Cards', value: radii.cardRadius },
    { label: 'Inputs', value: radii.inputRadius },
  ].filter((c) => c.value && px(c.value) > 0);

  const gaps = spacing.gaps.map((g) => px(g)).filter((g) => g >= 2 && g <= 64).sort((a, b) => a - b);
  const measures = [
    { label: 'Section padding', value: first(spacing.sectionPaddings[0]) },
    { label: 'Card padding', value: first(spacing.cardPaddings[0]) },
    { label: 'Largest gap', value: gaps.length ? `${gaps[gaps.length - 1]}px` : '' },
    { label: 'Smallest gap', value: gaps.length > 1 ? `${gaps[0]}px` : '' },
  ].filter((m) => px(m.value) > 0);
  const widest = Math.max(...measures.map((m) => px(m.value)), 1);

  const lifts = [
    { label: 'Card', value: shadows.cardShadow },
    { label: 'Button', value: shadows.buttonShadow },
    { label: 'Raised', value: shadows.elevatedShadow },
  ].filter((s) => s.value && s.value !== 'none').filter((s, i, list) => list.findIndex((o) => o.value === s.value) === i);
  const pageBg = data.colors.backgrounds[0] ?? '#111';

  if (corners.length === 0 && measures.length === 0) return null;

  return (
    <div className="rs-shape">
      {corners.length > 0 && (
        <div>
          <p className="rs-label">Corners</p>
          <div className="rs-corners">
            {corners.map((c) => (
              <div key={c.label} className="rs-corner">
                <span className="rs-corner-box" style={{ borderRadius: Math.min(px(c.value), 48) }} />
                <span className="rs-corner-name">{c.label}</span>
                <span className="rs-corner-value">{px(c.value) >= 999 ? 'pill' : c.value}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {measures.length > 0 && (
        <div>
          <p className="rs-label">Spacing{px(spacing.containerMaxWidth) > 0 ? ` · page width ${Math.round(px(spacing.containerMaxWidth))}px` : ''}</p>
          <div className="rs-measures">
            {measures.map((m) => (
              <div key={m.label} className="rs-measure">
                <span className="rs-measure-name">{m.label}</span>
                <span className="rs-measure-value">{m.value}</span>
                <span className="rs-measure-track"><i style={{ width: `${Math.max((px(m.value) / widest) * 100, 2)}%` }} /></span>
              </div>
            ))}
          </div>
        </div>
      )}

      {lifts.length > 0 && (
        <div className="rs-shape-wide">
          <p className="rs-label">Shadows</p>
          <div className="rs-lifts" style={{ backgroundColor: pageBg }}>
            {lifts.map((s) => (
              <span key={s.label} className="rs-lift" style={{ boxShadow: s.value }}>
                {s.label}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Rules ────────────────────────────────────────────────────────────────────

export function RulesSection({ data, patterns }: { readonly data: ExtractedDesignData; readonly patterns: DetectedPatterns | null }) {
  const rules = deriveGuidelines(data, patterns);
  if (rules.length === 0) return null;
  return (
    <div className="rs-rules">
      <div>
        <p className="rs-label">Do</p>
        <ul>
          {rules.map((r) => <li key={r.doText}><Check size={15} className="rs-rule-yes" aria-hidden="true" /><span>{r.doText}</span></li>)}
        </ul>
      </div>
      <div>
        <p className="rs-label">Don&apos;t</p>
        <ul>
          {rules.map((r) => <li key={r.dontText}><X size={15} className="rs-rule-no" aria-hidden="true" /><span>{r.dontText.replace(/^Don't\s+/i, '').replace(/^./, (c) => c.toUpperCase())}</span></li>)}
        </ul>
      </div>
    </div>
  );
}
