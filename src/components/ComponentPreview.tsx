import { useState } from 'react';
import type { ExtractedDesignData } from '@/types/extraction';
import { useFontLoader, resolveFont } from '@/hooks/use-font-loader';
import { px, clipWords } from '@/lib/text';

interface ComponentPreviewProps {
  readonly data: ExtractedDesignData;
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

/** Alpha of an rgba()/hsla() colour; 1 for anything opaque or unparsed. */
function alphaOf(color: string): number {
  const m = color.match(/rgba?\([^)]*?[,/]\s*([\d.]+%?)\s*\)$/i);
  if (!m || !/rgba|\//i.test(color)) return 1;
  const v = parseFloat(m[1]);
  return m[1].endsWith('%') ? v / 100 : v;
}

function isVisible(color: string): boolean {
  return !!color && color !== 'rgba(0, 0, 0, 0)' && color !== 'transparent' && color !== 'none';
}

// ── Button preview ──

function ButtonPreview({
  btn,
  pageBg,
  fallbackFont,
}: {
  readonly btn: ExtractedDesignData['components']['buttons'][0];
  readonly pageBg: string;
  readonly fallbackFont: string;
}) {
  const [hovered, setHovered] = useState(false);
  const hasHover = btn.hoverStyles && Object.keys(btn.hoverStyles).length > 0;

  const baseStyles: React.CSSProperties = {
    // A transparent fill is real for outlined, ghost and gradient buttons (the gradient is the fill)
    backgroundColor: isVisible(btn.background)
      ? btn.background
      : btn.backgroundImage || btn.variant === 'outlined' || btn.variant === 'ghost' ? 'transparent' : '#333',
    color: isVisible(btn.color) ? btn.color : contrastText(btn.background, '#fff'),
    borderRadius: btn.borderRadius,
    padding: btn.width && btn.height ? 0 : btn.visualPadding ?? btn.padding,
    fontSize: btn.fontSize,
    fontWeight: btn.fontWeight,
    fontFamily: btn.fontFamily || fallbackFont,
    letterSpacing: btn.letterSpacing && btn.letterSpacing !== 'normal' ? btn.letterSpacing : undefined,
    border: btn.border !== 'none' && isVisible(btn.border) ? btn.border : undefined,
    backgroundImage: btn.backgroundImage || undefined,
    boxShadow: btn.boxShadow !== 'none' ? btn.boxShadow : undefined,
    display: 'inline-flex',
    alignItems: 'center',
    gap: btn.gap && parseFloat(btn.gap) > 0 ? btn.gap : btn.hasIcon ? '8px' : undefined,
    // With the measured box the button is exactly the site's size, whatever its inner markup
    // (some sites pad an inner span). Older extractions have no box: padding, and a guessed
    // height when the site set a height instead of vertical padding.
    ...(btn.width && btn.height
      ? { width: btn.width, height: btn.height, boxSizing: 'border-box' as const }
      : { minHeight: parseFloat(btn.padding) === 0 ? Math.round((parseFloat(btn.fontSize) || 15) * 2.5) : undefined }),
    whiteSpace: 'nowrap',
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
    </div>
  );
}

/** One real piece of the site, alone on a lit stage in the site's own page colour. */
function Stage({ name, specs, wide = false, bg, color, children }: {
  readonly name: string;
  readonly specs: readonly string[];
  readonly wide?: boolean;
  readonly bg: string;
  readonly color: string;
  readonly children: React.ReactNode;
}) {
  return (
    <figure className="rs-stage" data-wide={wide || undefined}>
      <div className="rs-stage-floor" style={{ backgroundColor: bg, color }}>{children}</div>
      <figcaption>
        <span className="rs-stage-name">{name}</span>
        <span className="rs-stage-specs">{specs.filter(Boolean).join(' · ')}</span>
      </figcaption>
    </figure>
  );
}

const BUTTON_NAMES = ['Primary button', 'Secondary button', 'Quiet button'];
const radiusLabel = (value: string): string => (px(value) >= 999 ? 'pill' : value);

/**
 * Up to three buttons that look different from each other. The extractor already ranks
 * them (buttons[0] is the main call to action), so the order is kept as it comes.
 */
function pickButtons(buttons: ExtractedDesignData['components']['buttons']) {
  const seen = new Set<string>();
  return buttons.filter((b) => {
    const text = (b.textContent ?? '').trim();
    if (text.length < 2 || text.length > 28) return false;
    const key = `${b.background}|${b.backgroundImage}|${b.border}|${b.color}|${b.borderRadius}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 3);
}

/**
 * The site's real components: its own headline text in its own type, each real button
 * (with hover), a real surface and tag, all drawn from the measured styles.
 */
export function ComponentPreview({ data }: ComponentPreviewProps) {
  const { buttons, cards, badges } = data.components;
  const { scale } = data.typography;

  useFontLoader(data);

  const pageBg = data.colors.backgrounds[0] ?? '#ffffff';
  const pageText = contrastText(pageBg, data.colors.textColors[0] ?? '#000');
  const rawFont = scale[0]?.fontFamily ?? data.typography.fontFamilies[0] ?? 'inherit';
  const primaryFont = `${resolveFont(rawFont.split(',')[0].replace(/['"]/g, '').trim(), rawFont)}, system-ui, sans-serif`;
  const fontOf = (entry: { fontFamily?: string } | undefined) => (entry?.fontFamily ? `${resolveFont(entry.fontFamily, primaryFont)}, system-ui, sans-serif` : primaryFont);

  const withText = scale.filter((e) => e.sampleText?.trim());
  const headline = withText.find((e) => e.element === 'h1') ?? [...withText].filter((e) => /^h[1-3]$/.test(e.element)).sort((a, b) => px(b.fontSize) - px(a.fontSize))[0];
  const cardTitle = withText.find((e) => e.element === 'h3') ?? withText.find((e) => e.element === 'h4');
  const body = withText.filter((e) => e.element === 'p' && px(e.fontSize) >= 13 && px(e.fontSize) <= 20).sort((a, b) => b.sampleText.length - a.sampleText.length)[0];

  const shownButtons = pickButtons(buttons);
  const card = cards.find((c) => (isVisible(c.background) && alphaOf(c.background) > 0) || (c.border !== 'none' && px(c.border) > 0) || c.boxShadow !== 'none');
  const tag = badges.find((b) => isVisible(b.background) && px(b.padding) > 0);

  if (!headline && shownButtons.length === 0 && !card) return null;

  // Trust the headline's own colour only when it is one of the site's main text colours: an h1
  // measured mid-animation, or one whose first span is decorative, reports a colour nobody sees
  const mainText = data.colors.textColors.slice(0, 4);
  const headlineColor = headline && isVisible(headline.color) && mainText.includes(headline.color) ? headline.color : pageText;
  const headlineSize = headline ? Math.min(px(headline.fontSize), 64) : 0;
  const headlineRatio = headline && px(headline.fontSize) ? headlineSize / px(headline.fontSize) : 1;
  const cardBg = card && isVisible(card.background) ? card.background : pageBg;
  const cardText = alphaOf(cardBg) < 0.5 ? pageText : contrastText(cardBg, pageText);
  const fontName = /^(-apple-system|system-ui|BlinkMacSystemFont)$/i.test(rawFont.split(',')[0].trim()) ? 'system font' : rawFont.split(',')[0].replace(/['"]/g, '');

  return (
    <div className="rs-stages">
      {headline && (
        <Stage name="Headline" wide bg={pageBg} color={headlineColor} specs={[fontName, `${Math.round(px(headline.fontSize))}px`, `weight ${headline.fontWeight}`, headline.letterSpacing !== 'normal' ? `tracking ${Number(px(headline.letterSpacing).toFixed(2))}px` : '']}>
          <p style={{ fontSize: headlineSize, fontWeight: headline.fontWeight, lineHeight: 1.05, letterSpacing: headline.letterSpacing !== 'normal' ? `${(px(headline.letterSpacing) * headlineRatio).toFixed(2)}px` : undefined, fontFamily: fontOf(headline), textWrap: 'balance', textAlign: 'center', maxWidth: '20ch' }}>
            {clipWords(headline.sampleText.trim(), 70)}
          </p>
        </Stage>
      )}

      {shownButtons.map((btn, i) => (
        <Stage key={`${btn.selector}-${btn.textContent}`} name={BUTTON_NAMES[i]} bg={pageBg} color={pageText} specs={[`radius ${radiusLabel(btn.borderRadius)}`, btn.width && btn.height ? `${btn.width} × ${btn.height}px` : '', `padding ${btn.visualPadding ?? btn.padding}`, `${btn.fontSize} / ${btn.fontWeight}`]}>
          <ButtonPreview btn={btn} pageBg={pageBg} fallbackFont={primaryFont} />
        </Stage>
      ))}

      {card && (
        <Stage name="Surface" bg={pageBg} color={pageText} specs={[`radius ${card.borderRadius}`, px(card.padding) > 0 ? `padding ${card.padding}` : '', card.boxShadow !== 'none' ? 'shadow' : '', card.border !== 'none' && px(card.border) > 0 ? 'hairline' : '']}>
          <div
            style={{
              width: '100%',
              maxWidth: 300,
              backgroundColor: cardBg,
              borderRadius: card.borderRadius,
              padding: px(card.padding) > 0 ? card.padding : '24px',
              border: card.border !== 'none' && px(card.border) > 0 ? card.border : undefined,
              boxShadow: card.boxShadow !== 'none' ? card.boxShadow : undefined,
              color: cardText,
              fontFamily: primaryFont,
            }}
          >
            <p style={{ fontSize: Math.min(px(cardTitle?.fontSize) || 18, 20), fontWeight: cardTitle?.fontWeight ?? 600, letterSpacing: '-0.01em', fontFamily: fontOf(cardTitle) }}>
              {clipWords(cardTitle?.sampleText.trim() || 'Card title', 36)}
            </p>
            <p style={{ marginTop: 8, fontSize: Math.min(px(body?.fontSize) || 15, 15), lineHeight: 1.5, opacity: 0.66, fontFamily: fontOf(body) }}>
              {clipWords(body?.sampleText.trim() || 'Body text sits here in the site\u2019s own type.', 80)}
            </p>
          </div>
        </Stage>
      )}

      {tag && (
        <Stage name="Tag" bg={pageBg} color={pageText} specs={[`radius ${radiusLabel(tag.borderRadius)}`, `padding ${tag.padding}`, tag.fontSize]}>
          <span style={{ display: 'inline-block', backgroundColor: tag.background, color: isVisible(tag.color) ? tag.color : pageText, borderRadius: tag.borderRadius, padding: tag.padding, fontSize: tag.fontSize, fontFamily: primaryFont }}>New</span>
        </Stage>
      )}
    </div>
  );
}
