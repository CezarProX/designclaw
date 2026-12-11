import type { ExtractedDesignData } from '@/types/extraction';

interface SpacingShapeProps {
  readonly data: ExtractedDesignData;
}

function parsePxValue(value: string): number {
  return parseFloat(value) || 0;
}

function getDensityLabel(data: ExtractedDesignData): string {
  const sectionGap = parsePxValue(data.spacing.sectionPaddings[0] ?? '0');
  const cardPadding = parsePxValue(data.spacing.cardPaddings[0] ?? '0');
  const elementGap = parsePxValue(data.spacing.gaps[0] ?? '0');
  const avg = (sectionGap + cardPadding + elementGap) / 3;
  if (avg >= 40) return 'spacious';
  if (avg >= 20) return 'comfortable';
  if (avg >= 10) return 'compact';
  return 'dense';
}

function deriveBaseUnit(data: ExtractedDesignData): string {
  const values = [
    ...data.spacing.gaps,
    ...data.spacing.cardPaddings,
    ...data.spacing.sectionPaddings,
  ]
    .map(parsePxValue)
    .filter((v) => v > 0);
  if (values.length === 0) return '4px';
  function gcd(a: number, b: number): number {
    const ra = Math.round(a);
    const rb = Math.round(b);
    return rb === 0 ? ra : gcd(rb, ra % rb);
  }
  let base = Math.round(values[0]);
  for (let i = 1; i < Math.min(values.length, 6); i++) {
    base = gcd(base, Math.round(values[i]));
  }
  if (base < 2) base = 4;
  if (base > 16) base = 8;
  return `${base}px`;
}

function CornerArc({ radius }: { readonly radius: number }) {
  const size = 36;
  const pad = 1.5;
  const d = [
    `M ${pad} ${pad}`,
    `L ${pad} ${size - radius - pad}`,
    `A ${radius} ${radius} 0 0 0 ${pad + radius} ${size - pad}`,
    `L ${size - pad} ${size - pad}`,
  ].join(' ');
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} fill="none">
      <path d={d} stroke="#d1d5db" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function SpacingShape({ data }: SpacingShapeProps) {
  const { spacing, radii } = data;
  const density = getDensityLabel(data);
  const baseUnit = deriveBaseUnit(data);

  const spacingRows = [
    { label: 'Base unit', value: baseUnit },
    ...(spacing.sectionPaddings.length > 0
      ? [{ label: 'Section gap', value: spacing.sectionPaddings[0] }]
      : []),
    ...(spacing.cardPaddings.length > 0
      ? [{ label: 'Card padding', value: spacing.cardPaddings[0] }]
      : []),
    ...(spacing.gaps.length > 0
      ? [{ label: 'Element gap', value: spacing.gaps[0] }]
      : []),
  ].filter((r) => r.value && r.value !== 'none' && r.value !== '0px');

  const maxPx = Math.max(...spacingRows.map((r) => parsePxValue(r.value)), 1);

  const radiusRows = [
    { label: 'Cards', value: radii.cardRadius },
    { label: 'Buttons', value: radii.buttonRadius },
    { label: 'Inputs', value: radii.inputRadius },
  ].filter((r) => r.value && r.value !== '0px');

  return (
    <section className="space-y-10 border-t border-border pt-10">
      <div className="flex items-baseline justify-between">
        <h3 className="text-sm font-semibold tracking-tight text-foreground">
          Spacing &amp; Shape
        </h3>
        <span className="rounded-full bg-muted px-2.5 py-0.5 font-mono text-[11px] text-muted-foreground">
          {density}
        </span>
      </div>

      {/* Spacing rows — clean, no table chrome */}
      <div className="space-y-4">
        {spacingRows.map((row) => {
          const px = parsePxValue(row.value);
          const barWidth = Math.max((px / maxPx) * 100, 3);
          return (
            <div key={row.label} className="space-y-1.5">
              <div className="flex items-baseline justify-between">
                <span className="text-xs font-normal text-muted-foreground">{row.label}</span>
                <span className="font-mono text-[11px] font-medium text-foreground/80">
                  {row.value}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-muted">
                <div
                  className="h-1.5 rounded-full bg-foreground/20"
                  style={{ width: `${barWidth}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Border radius — clean rows with SVG arcs */}
      {radiusRows.length > 0 && (
        <div className="space-y-5">
          <p className="text-xs font-semibold uppercase tracking-widest text-foreground">
            Border Radius
          </p>
          <div className="space-y-4">
            {radiusRows.map((row) => {
              const rawPx = parsePxValue(row.value);
              const isPill = rawPx >= 999;
              const r = isPill ? 26 : Math.max(Math.min(rawPx, 26), 2);
              return (
                <div key={row.label} className="flex items-center gap-4">
                  <CornerArc radius={r} />
                  <div className="flex flex-1 items-baseline justify-between">
                    <span className="text-xs font-normal text-muted-foreground">{row.label}</span>
                    <span className="font-mono text-[11px] font-medium text-foreground/80">
                      {isPill ? `${row.value} · pill` : row.value}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
