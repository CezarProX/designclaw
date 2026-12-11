import { Check, X } from 'lucide-react';
import type { ExtractedDesignData, DetectedPatterns } from '@/types/extraction';

interface DesignGuidelinesProps {
  readonly data: ExtractedDesignData;
  readonly patterns: DetectedPatterns | null;
}

interface Guideline {
  readonly doText: string;
  readonly dontText: string;
}

function rgbToHex(rgb: string): string {
  const match = rgb.match(/\d+/g);
  if (!match || match.length < 3) return rgb;
  const [r, g, b] = match.map(Number);
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

function toHex(color: string): string {
  return color.startsWith('rgb') ? rgbToHex(color) : color;
}

export function deriveGuidelines(
  data: ExtractedDesignData,
  patterns: DetectedPatterns | null,
): readonly Guideline[] {
  const guidelines: Guideline[] = [];
  const { colors, typography, radii, animations, spacing, meta } = data;

  // Typography
  if (typography.fontFamilies.length >= 2) {
    const display = typography.fontFamilies[0].split(',')[0].replace(/['"]/g, '').trim();
    const body = typography.fontFamilies[1].split(',')[0].replace(/['"]/g, '').trim();
    guidelines.push({
      doText: `Use ${display} for headings and ${body} for body text throughout.`,
      dontText: `Don't introduce additional font families beyond this pairing.`,
    });
  } else if (typography.fontFamilies.length === 1) {
    const font = typography.fontFamilies[0].split(',')[0].replace(/['"]/g, '').trim();
    guidelines.push({
      doText: `Use ${font} as the single typeface across all UI elements.`,
      dontText: `Don't add decorative or secondary fonts that break the single-family system.`,
    });
  }

  // Primary accent
  if (colors.accents.length > 0) {
    const hex = toHex(colors.accents[0]);
    guidelines.push({
      doText: `Use ${hex} exclusively for primary calls-to-action and brand emphasis.`,
      dontText: `Don't use highly saturated colors for large background areas.`,
    });
  }

  // Border radius
  if (radii.buttonRadius && radii.buttonRadius !== '0px') {
    guidelines.push({
      doText: `Apply ${radii.buttonRadius} border-radius to buttons and input fields.`,
      dontText: `Don't mix sharp and rounded corners within the same component group.`,
    });
  }

  // Color hierarchy
  {
    const bgHex = colors.backgrounds[0] ? toHex(colors.backgrounds[0]) : null;
    const textHex = colors.textColors[0] ? toHex(colors.textColors[0]) : null;
    if (bgHex && textHex) {
      guidelines.push({
        doText: `Maintain ${bgHex} backgrounds with ${textHex} text for visual hierarchy.`,
        dontText: meta.darkMode
          ? `Don't use white or light backgrounds for main content.`
          : `Don't apply dark backgrounds to main content sections.`,
      });
    }
  }

  // Spacing
  {
    const sectionGap = spacing.sectionPaddings[0];
    if (sectionGap) {
      guidelines.push({
        doText: `Use a 4px base unit with section gaps up to ${sectionGap}.`,
        dontText: `Don't compress content below the established spacing rhythm.`,
      });
    }
  }

  // Shadows or no shadows
  if (
    data.shadows.cardShadow === 'none' &&
    data.shadows.buttonShadow === 'none'
  ) {
    guidelines.push({
      doText: `Create depth through background color changes and generous spacing.`,
      dontText: `Don't use box-shadows for elevation in this design system.`,
    });
  } else if (data.shadows.cardShadow !== 'none') {
    guidelines.push({
      doText: `Use subtle shadows on cards and elevated elements for depth.`,
      dontText: `Don't use heavy drop-shadows that create harsh visual separation.`,
    });
  }

  // Gradients
  if (colors.gradients.length > 0) {
    guidelines.push({
      doText: `Apply gradients to accent elements and hero sections.`,
      dontText: `Don't use flat solid colors where gradients are specified.`,
    });
  }

  // Animations
  if (animations.entrancePattern !== 'none') {
    guidelines.push({
      doText: `Use ${animations.entrancePattern} animations on scroll-revealed content.`,
      dontText: `Don't add bouncy or playful animations that contradict the motion style.`,
    });
  }

  return guidelines.slice(0, 6);
}

export function DesignGuidelines({ data, patterns }: DesignGuidelinesProps) {
  const guidelines = deriveGuidelines(data, patterns);
  if (guidelines.length === 0) return null;

  return (
    <section className="space-y-8 border-t border-border pt-10">
      <h3 className="text-xs font-semibold uppercase tracking-widest text-foreground">
        Guidelines
      </h3>

      {/* Paired DO / DON'T for each rule */}
      <div className="space-y-5">
        {guidelines.map((g) => (
          <div key={g.doText} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {/* Do */}
            <div className="flex gap-2.5 rounded-xl border border-emerald-400/15 bg-emerald-400/[0.06] px-4 py-3">
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
              <p className="text-[13px] leading-relaxed text-foreground/80">{g.doText}</p>
            </div>
            {/* Don't */}
            <div className="flex gap-2.5 rounded-xl border border-red-400/15 bg-red-400/[0.06] px-4 py-3">
              <X className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" />
              <p className="text-[13px] leading-relaxed text-foreground/80">{g.dontText}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
