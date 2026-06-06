import { useState } from 'react';
import type { ExtractedDesignData } from '@/types/extraction';
import { useFontLoader, resolveFont } from '@/hooks/use-font-loader';

interface ComponentPreviewProps {
  readonly data: ExtractedDesignData;
  readonly domain: string;
  readonly screenshot: string | null;
  readonly screenshotUrl?: string | null;
}

// ── Soft preview container — no hard borders ──

function PreviewCard({
  label,
  children,
  bg,
  textColor,
}: {
  readonly label: string;
  readonly children: React.ReactNode;
  readonly bg?: string;
  readonly textColor?: string;
}) {
  return (
    <div className="space-y-3">
      <p className="font-mono text-[11px] uppercase tracking-wider text-gray-400">
        {label}
      </p>
      <div
        className="flex min-h-[100px] items-center justify-center rounded-2xl p-8"
        style={{
          backgroundColor: bg || '#fafafa',
          color: textColor,
          boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.04)',
        }}
      >
        {children}
      </div>
    </div>
  );
}

function isDark(color: string): boolean {
  const match = color.match(/\d+/g);
  if (!match || match.length < 3) return false;
  const [r, g, b] = match.map(Number);
  return 0.299 * r + 0.587 * g + 0.114 * b < 128;
}

function contrastText(bg: string, fallback: string): string {
  if (!bg || bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent') return fallback;
  return isDark(bg) ? '#ffffff' : '#000000';
}

function isVisible(color: string): boolean {
  return !!color && color !== 'rgba(0, 0, 0, 0)' && color !== 'transparent' && color !== 'none';
}

// ── Button preview ──

function ButtonPreview({
  btn,
  pageBg,
  fallbackFont,
  compact,
}: {
  readonly btn: ExtractedDesignData['components']['buttons'][0];
  readonly pageBg: string;
  readonly fallbackFont: string;
  readonly compact?: boolean;
}) {
  const [hovered, setHovered] = useState(false);
  const hasHover = btn.hoverStyles && Object.keys(btn.hoverStyles).length > 0;

  const baseStyles: React.CSSProperties = {
    backgroundColor: isVisible(btn.background)
      ? btn.background
      : btn.variant === 'outlined' || btn.variant === 'ghost' ? 'transparent' : '#333',
    color: isVisible(btn.color) ? btn.color : contrastText(btn.background, '#fff'),
    borderRadius: btn.borderRadius,
    padding: compact ? '8px 16px' : btn.padding,
    fontSize: compact ? '13px' : btn.fontSize,
    fontWeight: btn.fontWeight,
    fontFamily: btn.fontFamily || fallbackFont,
    letterSpacing: btn.letterSpacing && btn.letterSpacing !== 'normal' ? btn.letterSpacing : undefined,
    border: btn.border !== 'none' && isVisible(btn.border) ? btn.border : undefined,
    backgroundImage: btn.backgroundImage || undefined,
    boxShadow: btn.boxShadow !== 'none' ? btn.boxShadow : undefined,
    display: 'inline-flex',
    alignItems: 'center',
    gap: btn.hasIcon ? '8px' : undefined,
    minWidth: compact ? undefined : '180px',
    justifyContent: 'center',
    textAlign: 'center' as const,
    transition: btn.transition || '0.3s ease-in-out',
    cursor: 'default',
  };

  const hoverOverrides: React.CSSProperties = hovered && hasHover ? {
    ...(btn.hoverStyles.backgroundColor && { backgroundColor: btn.hoverStyles.backgroundColor }),
    ...(btn.hoverStyles.color && { color: btn.hoverStyles.color }),
    ...(btn.hoverStyles.boxShadow && { boxShadow: btn.hoverStyles.boxShadow }),
    ...(btn.hoverStyles.transform && { transform: btn.hoverStyles.transform }),
    ...(btn.hoverStyles.borderColor && { borderColor: btn.hoverStyles.borderColor }),
    ...(btn.hoverStyles.backgroundImage && { backgroundImage: btn.hoverStyles.backgroundImage }),
    ...(btn.hoverStyles.opacity && { opacity: Number(btn.hoverStyles.opacity) }),
  } : {};

  return (
    <div className="space-y-1">
      <button
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{ ...baseStyles, ...hoverOverrides }}
      >
        {btn.textContent || 'Get Started'}
        {btn.hasIcon && (
          <svg width="11" height="10" viewBox="0 0 11 10" fill="none" style={{ transform: 'rotate(-45deg)' }}>
            <path d="M0.55 5H10.45M10.45 5L6.74 1.29M10.45 5L6.74 8.71" stroke="currentColor" strokeWidth="1.12" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </button>
      {hasHover && (
        <p className="text-center text-[10px] text-gray-400">hover to preview</p>
      )}
    </div>
  );
}

// ── Button scoring ──

const CTA_WORDS = [
  'contact', 'get in touch', 'get started', 'sign up', 'buy', 'book',
  'schedule', 'try', 'start', 'download', 'subscribe', 'join', 'free',
  'learn more', 'discover', 'explore', 'watch', 'shop', 'see more',
];

function scoreButton(btn: ExtractedDesignData['components']['buttons'][0]): number {
  const text = (btn.textContent ?? '').toLowerCase().trim();
  const words = text.split(/\s+/).filter(Boolean);
  const hasCtaWord = CTA_WORDS.some((w) => text.includes(w));
  let score = 0;
  if (btn.variant === 'gradient') score += 10;
  if (hasCtaWord) score += 16;
  if (isVisible(btn.background) || btn.backgroundImage) score += 3;
  if (parseFloat(btn.borderRadius) >= 50) score += 2;
  if (btn.hasIcon) score += 1;
  if (text.length > 60) score -= 15;
  if (!isVisible(btn.background) && !btn.backgroundImage) score -= 5;
  if (!hasCtaWord && words.length <= 2) score -= 8;
  if (!hasCtaWord && /^[A-ZÀ-ÿ][A-Za-zÀ-ÿ’’.-]+$/.test(text)) score -= 10;
  return score;
}

function selectButtons(buttons: ExtractedDesignData['components']['buttons']) {
  if (!buttons.length) return { primary: undefined, secondary: undefined };
  const scored = buttons.map((btn) => ({ btn, score: scoreButton(btn) }));
  scored.sort((a, b) => b.score - a.score);
  const primary = scored[0]?.btn;
  const secondary = scored.length > 1
    ? scored.find((s) => s.btn.variant !== primary?.variant)?.btn ?? scored[1]?.btn
    : undefined;
  return { primary, secondary };
}

// ── Input preview ──

function InputPreview({
  input,
  pageBg,
  primaryFont,
}: {
  readonly input: ExtractedDesignData['components']['inputs'][0];
  readonly pageBg: string;
  readonly primaryFont: string;
}) {
  const inputBg = isVisible(input.background) ? input.background : pageBg;
  return (
    <div
      className="flex w-full max-w-sm items-center gap-3"
      style={{
        backgroundColor: inputBg,
        border: isVisible(input.border) ? input.border : '1px solid rgba(0,0,0,0.12)',
        borderRadius: input.borderRadius || '8px',
        padding: input.padding || '12px 16px',
        fontFamily: primaryFont,
      }}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 opacity-30">
        <circle cx="11" cy="11" r="8" />
        <line x1="21" y1="21" x2="16.65" y2="16.65" />
      </svg>
      <span className="text-sm opacity-30">Type something...</span>
    </div>
  );
}

function SpecPill({
  label,
  value,
}: {
  readonly label: string;
  readonly value: string;
}) {
  return (
    <div className="rounded-full border border-black/5 bg-white/70 px-3 py-1.5 text-[11px] text-gray-600">
      <span className="font-medium text-gray-900">{label}</span>
      {' '}
      {value}
    </div>
  );
}

export function ComponentPreview({ data, domain, screenshot, screenshotUrl }: ComponentPreviewProps) {
  const { buttons, cards, inputs } = data.components;
  const { scale } = data.typography;

  useFontLoader(data);

  const imgSrc = screenshotUrl ?? (screenshot ? `data:image/png;base64,${screenshot}` : null);
  const pageBg = data.colors.backgrounds[0] ?? '#ffffff';
  const pageText = contrastText(pageBg, data.colors.textColors[0] ?? '#000');
  const rawFont = scale[0]?.fontFamily ?? data.typography.fontFamilies[0] ?? 'inherit';
  const primaryFont = resolveFont(
    rawFont.split(',')[0].replace(/['"]/g, '').trim(),
    rawFont,
  );

  const heroEntry = scale
    .filter((e) => e.element === 'h1' || e.element === 'h2')
    .sort((a, b) => parseFloat(b.fontSize) - parseFloat(a.fontSize))[0];

  const { primary: primaryBtn, secondary: secondaryBtn } = selectButtons(buttons);
  const primaryCard = cards.find((c) => isVisible(c.background) || isVisible(c.border)) ?? cards[0];
  const primaryInput = inputs[0];

  return (
    <section className="space-y-8 border-t border-gray-100 pt-10">
      <h3 className="text-xs font-semibold uppercase tracking-widest text-gray-900">
        Visual Workflow
      </h3>

      <div className="space-y-6">
        {imgSrc && (
          <PreviewCard label="Captured Hero" bg={pageBg} textColor={pageText}>
            <div className="w-full space-y-4">
              <div className="overflow-hidden rounded-[28px] border border-black/5 bg-white/60 shadow-[0_18px_50px_rgba(0,0,0,0.08)]">
                <img
                  src={imgSrc}
                  alt={`Captured hero reference from ${domain}`}
                  className="h-[260px] w-full object-cover object-top"
                />
              </div>
              {heroEntry && (
                <div className="flex flex-wrap gap-2">
                  <SpecPill label="headline" value={heroEntry.fontSize} />
                  <SpecPill label="weight" value={heroEntry.fontWeight} />
                  {heroEntry.fontFamily && <SpecPill label="font" value={heroEntry.fontFamily} />}
                </div>
              )}
            </div>
          </PreviewCard>
        )}

        {(primaryBtn || secondaryBtn) && (
          <PreviewCard label="Detected CTA Styles" bg={pageBg} textColor={pageText}>
            <div className="flex w-full flex-wrap items-center justify-center gap-4">
              {primaryBtn && <ButtonPreview btn={primaryBtn} pageBg={pageBg} fallbackFont={primaryFont} />}
              {secondaryBtn && secondaryBtn !== primaryBtn && (
                <ButtonPreview btn={secondaryBtn} pageBg={pageBg} fallbackFont={primaryFont} compact />
              )}
            </div>
          </PreviewCard>
        )}

        {primaryInput && (
          <PreviewCard label="Detected Input Style" bg={pageBg} textColor={pageText}>
            <div className="w-full space-y-4">
              <InputPreview input={primaryInput} pageBg={pageBg} primaryFont={primaryFont} />
              <div className="flex flex-wrap gap-2">
                <SpecPill label="radius" value={primaryInput.borderRadius || '0px'} />
                <SpecPill label="padding" value={primaryInput.padding || 'n/a'} />
                <SpecPill label="border" value={primaryInput.border || 'none'} />
              </div>
            </div>
          </PreviewCard>
        )}

        {primaryCard && (
          <PreviewCard label="Detected Surface Style" bg={pageBg}>
            <div className="w-full max-w-[24rem] space-y-4">
              <div style={{
                backgroundColor: isVisible(primaryCard.background) ? primaryCard.background : pageBg,
                borderRadius: primaryCard.borderRadius,
                padding: primaryCard.padding || '24px',
                border: primaryCard.border !== 'none' && isVisible(primaryCard.border) ? primaryCard.border : '1px solid rgba(0,0,0,0.08)',
                boxShadow: primaryCard.boxShadow !== 'none' ? primaryCard.boxShadow : undefined,
                color: isVisible(primaryCard.background) ? contrastText(primaryCard.background, pageText) : pageText,
                fontFamily: primaryFont,
              }}>
                <div className="space-y-3">
                  <div className="h-24 rounded-[inherit] bg-black/[0.03]" />
                  <div className="h-3 w-28 rounded-full bg-current opacity-90" />
                  <div className="h-3 w-40 rounded-full bg-current opacity-35" />
                  <div className="h-3 w-32 rounded-full bg-current opacity-20" />
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <SpecPill label="radius" value={primaryCard.borderRadius || '0px'} />
                <SpecPill label="padding" value={primaryCard.padding || 'n/a'} />
                {primaryCard.boxShadow !== 'none' && <SpecPill label="shadow" value="detected" />}
                {primaryCard.border !== 'none' && <SpecPill label="border" value="detected" />}
              </div>
            </div>
          </PreviewCard>
        )}
      </div>
    </section>
  );
}
