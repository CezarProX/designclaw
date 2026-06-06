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

  const hasNestedFrame = cards.some((c) => c.hasInnerCard);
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

function detectColorStrategy(data: ExtractedDesignData): ColorStrategy {
  const { accents, gradients, backgrounds, textColors } = data.colors;
  const uniqueAccents = new Set(accents).size;

  if (gradients.length >= 3) return 'gradient-heavy';
  if (uniqueAccents >= 2) return 'dual-accent';

  // Check if most colors are grayscale
  const isGrayscale = (color: string): boolean => {
    const match = color.match(/\d+/g);
    if (!match || match.length < 3) return false;
    const [r, g, b] = match.map(Number);
    return Math.abs(r - g) < 20 && Math.abs(g - b) < 20;
  };

  const allColors = [...backgrounds, ...textColors];
  const grayCount = allColors.filter(isGrayscale).length;
  const grayRatio = grayCount / Math.max(allColors.length, 1);

  if (grayRatio > 0.7 && uniqueAccents >= 1) return 'monochrome-plus-accent';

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

  if (keyframes.length === 0 && transitions.length === 0 && jsLibraries.length === 0) return 'no-entrance';

  const hasBlur = keyframes.some(
    (k) => k.css.includes('blur') || k.name.includes('blur')
  );
  if (hasBlur) return 'blur-entrance';

  if (entrancePattern === 'slide' || keyframes.some((k) => k.css.includes('translateY'))) {
    return 'slide-up';
  }

  const hasScrollTrigger = data.animations.hasIntersectionObserver &&
    keyframes.some((k) => k.name.includes('reveal') || k.name.includes('appear'));
  if (hasScrollTrigger) return 'scroll-triggered';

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
