import type {
  ExtractedDesignData,
  DetectedPatterns,
  CardSystem,
  ButtonStyleType,
  ColorStrategy,
  TypographyStrategy,
  MotionStrategy,
  SpacingStrategy,
  ModeDetected,
} from '../types.js';

/**
 * Heuristic pattern detection — classifies the site's design approach.
 */
export function detectPatterns(data: ExtractedDesignData): DetectedPatterns {
  return {
    cardSystem: detectCardSystem(data),
    buttonStyle: detectButtonStyle(data),
    colorStrategy: detectColorStrategy(data),
    typographyStrategy: detectTypographyStrategy(data),
    motionStrategy: detectMotionStrategy(data),
    spacingStrategy: detectSpacingStrategy(data),
    modeDetected: detectMode(data),
  };
}

function detectCardSystem(data: ExtractedDesignData): CardSystem {
  const { cards } = data.components;
  if (!cards.length) return 'flat-surface';

  const hasGradientBorder = cards.some((c) => c.border.includes('gradient'));
  if (hasGradientBorder) return 'gradient-border-wrapper';

  // hasInnerCard = an inner surface with its own fill and radius; require it on
  // a real share of cards, not one stray match.
  const nestedShare = cards.filter((c) => c.hasInnerCard).length / cards.length;
  const hasNestedFrame = cards.length >= 2 ? nestedShare >= 0.3 : nestedShare === 1;
  if (hasNestedFrame) return 'nested-frame';

  const hasShadow = cards.some((c) => c.boxShadow !== 'none');
  const hasBorder = cards.some(
    (c) => c.border && c.border !== 'none' && !c.border.includes('0px')
  );

  if (hasShadow && !hasBorder) return 'shadow-float';
  if (hasBorder) return 'border-card';

  return 'flat-surface';
}

function detectButtonStyle(data: ExtractedDesignData): ButtonStyleType {
  const { buttons } = data.components;
  if (!buttons.length) return 'solid-pill';

  const parsePadding = (padding: string): number => {
    const values = padding.split(' ').map((value) => parseFloat(value) || 0);
    if (values.length === 0) return 0;
    if (values.length === 1) return values[0] * 2;
    if (values.length === 2) return values[0] + values[1];
    return values[0] + values[1];
  };

  const representative = buttons
    .slice(0, 10)
    .map((button) => {
      let score = parsePadding(button.padding);
      if (button.variant === 'gradient') score += 40;
      if (button.variant === 'solid') score += 30;
      if (button.variant === 'outlined') score += 20;
      if (button.variant === 'ghost') score += 5;
      if (button.boxShadow !== 'none') score += 10;
      if (button.hasIcon) score += 4;
      if (button.textContent.length > 0 && button.textContent.length <= 30) score += 8;
      return { button, score };
    })
    .sort((a, b) => b.score - a.score)[0]?.button ?? buttons[0];

  const radius = parseFloat(representative.borderRadius);

  const hasGradient = representative.background.includes('gradient') ||
    representative.background.includes('linear') ||
    (representative.backgroundImage && representative.backgroundImage.includes('gradient'));

  if (hasGradient) return 'gradient-shift';

  const hasShadow = representative.boxShadow !== 'none';
  const isRounded = radius > 20;

  if (hasShadow && isRounded) return 'metallic-pill';

  const isTransparent = representative.background === 'rgba(0, 0, 0, 0)' ||
    representative.background === 'transparent';

  if (isTransparent && representative.border && !representative.border.includes('0px')) return 'ghost';

  const hasBorder = representative.border && !representative.border.includes('0px') &&
    representative.border !== 'none';
  if (hasBorder) return 'outlined';

  return 'solid-pill';
}

/** [r, g, b] from an rgb()/rgba() string, or null. */
function parseRgb(color: string): [number, number, number] | null {
  const m = color.match(/rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** Hue in degrees and HSL saturation (0-1). */
function hueSat([r, g, b]: [number, number, number]): { hue: number; sat: number } {
  const [rn, gn, bn] = [r / 255, g / 255, b / 255];
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  const l = (max + min) / 2;
  if (d === 0) return { hue: 0, sat: 0 };
  const sat = d / (1 - Math.abs(2 * l - 1));
  let hue = max === rn ? ((gn - bn) / d) % 6 : max === gn ? (bn - rn) / d + 2 : (rn - gn) / d + 4;
  hue *= 60;
  return { hue: hue < 0 ? hue + 360 : hue, sat };
}

function isSaturated(color: string): boolean {
  const rgb = parseRgb(color);
  return rgb ? hueSat(rgb).sat >= 0.3 : false;
}

function detectColorStrategy(data: ExtractedDesignData): ColorStrategy {
  const { accents, gradients } = data.colors;

  // Only gradients with a coloured stop count — black/white overlay fades don't.
  const colorfulGradients = gradients.filter((g) => (g.match(/rgba?\([^)]+\)/g) || []).some(isSaturated));
  if (colorfulGradients.length >= 3) return 'gradient-heavy';

  const hues = accents
    .map(parseRgb)
    .filter((rgb): rgb is [number, number, number] => rgb !== null)
    .map((rgb) => hueSat(rgb).hue);
  const distinctHues = hues.filter((h, i) => hues.slice(0, i).every((prev) => {
    const diff = Math.abs(prev - h);
    return Math.min(diff, 360 - diff) > 40;
  }));

  if (distinctHues.length >= 2) return 'dual-accent';
  if (distinctHues.length === 1) return 'monochrome-plus-accent';
  return 'muted-palette';
}

function detectTypographyStrategy(data: ExtractedDesignData): TypographyStrategy {
  const families = data.typography.fontFamilies;
  const uniqueFamilies = new Set(
    families.map((f) => f.split(',')[0].trim().replace(/["']/g, ''))
  );

  if (uniqueFamilies.size <= 1) return 'single-family';

  const hasMonospace = [...uniqueFamilies].some(
    (f) => f.toLowerCase().includes('mono') || f.toLowerCase().includes('code')
  );
  if (hasMonospace) return 'mono-accent';

  return 'display-plus-body';
}

function detectMotionStrategy(data: ExtractedDesignData): MotionStrategy {
  const { keyframes, transitions, entrancePattern, jsLibraries } = data.animations;

  // JS animation libraries indicate richer motion
  const hasGSAP = jsLibraries.some((l) => l.name === 'GSAP' || l.name === 'GSAP ScrollTrigger');
  const hasScrollLib = jsLibraries.some((l) => l.category === 'scroll');

  if (hasGSAP || (hasScrollLib && keyframes.length > 3)) return 'scroll-triggered';

  // IntersectionObserver instances are counted by the crawler, so this means
  // the page really wires up scroll reveals.
  if (data.animations.hasIntersectionObserver && (keyframes.length > 0 || transitions.length > 5)) {
    return 'scroll-triggered';
  }

  if (keyframes.length === 0 && transitions.length === 0 && jsLibraries.length === 0) return 'no-entrance';

  const hasBlur = keyframes.some(
    (k) => k.css.includes('blur') || k.name.includes('blur')
  );
  if (hasBlur) return 'blur-entrance';

  if (entrancePattern === 'slide' || keyframes.some((k) => k.css.includes('translateY'))) {
    return 'slide-up';
  }

  if (entrancePattern === 'fade' || keyframes.some((k) => k.css.includes('opacity'))) {
    return 'fade-only';
  }

  return 'fade-only';
}

function detectSpacingStrategy(data: ExtractedDesignData): SpacingStrategy {
  const sectionPaddings = data.spacing.sectionPaddings;

  // Parse average padding value
  const avgPadding = sectionPaddings.reduce((sum, p) => {
    const values = p.split(' ').map((v) => parseFloat(v));
    return sum + (values[0] || 0);
  }, 0) / Math.max(sectionPaddings.length, 1);

  if (avgPadding > 80) return 'generous-luxury';
  if (avgPadding < 30) return 'dense-dashboard';

  return 'standard-saas';
}

function detectMode(data: ExtractedDesignData): ModeDetected {
  if (data.meta.darkMode) return 'void';

  const bgColors = data.colors.backgrounds;
  const hasWhiteBg = bgColors.some((c) => {
    const match = c.match(/\d+/g);
    if (!match) return false;
    const [r, g, b] = match.map(Number);
    return r > 240 && g > 240 && b > 240;
  });

  if (hasWhiteBg) return 'canvas';

  return 'other';
}
