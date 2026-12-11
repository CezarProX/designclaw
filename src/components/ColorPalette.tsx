import { useState } from 'react';
import type { ExtractedDesignData, EnrichedPalette, EnrichedColor } from '@/types/extraction';

interface ColorPaletteProps {
  readonly data: ExtractedDesignData;
  readonly enrichedPalette?: EnrichedPalette | null;
}

function rgbToHex(rgb: string): string {
  const match = rgb.match(/\d+/g);
  if (!match || match.length < 3) return rgb;
  const [r, g, b] = match.map(Number);
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

function getLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return 128;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

// ── Enriched swatch — color bar with name + description ──

function EnrichedSwatch({ color }: { readonly color: EnrichedColor }) {
  const hex = color.hex.startsWith('rgb') ? rgbToHex(color.hex) : color.hex;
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
    <button type="button" onClick={copy} className="rs-swatch" title={`Copy ${hex}`}>
      <span className="rs-swatch-chip" style={{ backgroundColor: hex }} />
      <span className="rs-swatch-text">
        <span className="rs-swatch-name">{color.name}</span>
        <span className="rs-swatch-hex">{copied ? 'Copied' : hex.toUpperCase()}</span>
        {color.description && <span className="rs-swatch-role">{color.description}</span>}
      </span>
    </button>
  );
}

function EnrichedColorGroup({
  label,
  colors,
}: {
  readonly label: string;
  readonly colors: readonly EnrichedColor[];
}) {
  if (colors.length === 0) return null;
  return (
    <div className="space-y-4">
      <p className="text-[11px] font-medium uppercase tracking-widest text-muted-foreground/80">
        {label}
      </p>
      <div className="rs-swatches">
        {colors.map((c) => (
          <EnrichedSwatch key={c.hex} color={c} />
        ))}
      </div>
    </div>
  );
}

// ── Simple swatch — tall color block with hex overlay ──

function SimpleSwatch({ color }: { readonly color: string }) {
  const hex = color.startsWith('rgb') ? rgbToHex(color) : color;
  const isLight = getLuminance(hex) > 200;
  const textOnColor = isLight ? 'text-black/70' : 'text-white/70';

  return (
    <div
      className="group relative flex items-end overflow-hidden rounded-xl p-3 transition-all hover:shadow-lg hover:scale-[1.01]"
      style={{
        backgroundColor: color,
        border: isLight ? '1px solid hsl(0 0% 90%)' : undefined,
        height: 88,
      }}
    >
      <span className={`font-mono text-[11px] font-normal ${textOnColor}`}>
        {hex}
      </span>
    </div>
  );
}

function SimpleColorGroup({
  label,
  colors,
}: {
  readonly label: string;
  readonly colors: readonly string[];
}) {
  if (colors.length === 0) return null;
  return (
    <div className="space-y-4">
      <p className="text-[11px] font-medium uppercase tracking-widest text-muted-foreground/80">
        {label}
      </p>
      <div className="grid grid-cols-3 gap-3">
        {colors.slice(0, 6).map((c) => (
          <SimpleSwatch key={c} color={c} />
        ))}
      </div>
    </div>
  );
}

// ── Main component ──

export function ColorPalette({ data, enrichedPalette }: ColorPaletteProps) {
  const hasEnriched =
    enrichedPalette &&
    (enrichedPalette.brand.length > 0 ||
      enrichedPalette.accent.length > 0 ||
      enrichedPalette.neutrals.length > 0);

  if (hasEnriched) {
    return (
      <section className="space-y-6">
        <h3 className="text-xs font-semibold uppercase tracking-widest text-foreground">
          Color Palette
        </h3>
        <EnrichedColorGroup label="Brand" colors={enrichedPalette.brand} />
        <EnrichedColorGroup label="Accent" colors={enrichedPalette.accent} />
        <EnrichedColorGroup label="Neutrals" colors={enrichedPalette.neutrals} />
      </section>
    );
  }

  const { backgrounds, accents, borders } = data.colors;
  return (
    <section className="space-y-6">
      <h3 className="text-xs font-semibold uppercase tracking-widest text-foreground">
        Color Palette
      </h3>
      <SimpleColorGroup label="Brand" colors={accents} />
      <SimpleColorGroup label="Backgrounds" colors={backgrounds} />
      <SimpleColorGroup label="Neutrals" colors={borders} />
    </section>
  );
}
