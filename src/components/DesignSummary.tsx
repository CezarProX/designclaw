import { ExternalLink } from 'lucide-react';
import type { ExtractedDesignData, DetectedPatterns } from '@/types/extraction';

interface DesignSummaryProps {
  readonly url: string;
  readonly domain: string;
  readonly screenshot: string | null;
  /** If provided, used directly as img src (for history pages with public URLs) */
  readonly screenshotUrl?: string | null;
  readonly data: ExtractedDesignData | null;
  readonly patterns: DetectedPatterns | null;
  /** AI-generated design tagline (e.g. "Dark Luxury Design") */
  readonly designTagline?: string | null;
  /** AI-generated one-sentence design description */
  readonly designDescription?: string | null;
}

const PATTERN_LABELS: Record<string, Record<string, string>> = {
  colorStrategy: {
    'monochrome-plus-accent': 'monochrome',
    'dual-accent': 'dual accent',
    'gradient-heavy': 'gradient-heavy',
    'muted-palette': 'muted',
  },
  buttonStyle: {
    'metallic-pill': 'metallic',
    'gradient-shift': 'gradient',
    'solid-pill': 'solid',
    'ghost': 'ghost',
    'outlined': 'outlined',
  },
  spacingStrategy: {
    'generous-luxury': 'spacious',
    'standard-saas': 'standard',
    'dense-dashboard': 'dense',
  },
  modeDetected: {
    'void': 'dark mode',
    'canvas': 'light mode',
    'other': 'mixed',
  },
  cardSystem: {
    'gradient-border-wrapper': 'gradient cards',
    'shadow-float': 'shadow cards',
    'border-card': 'bordered',
    'flat-surface': 'flat',
    'nested-frame': 'nested',
  },
  motionStrategy: {
    'blur-entrance': 'blur transitions',
    'fade-only': 'fade',
    'slide-up': 'slide-up',
    'no-entrance': 'minimal motion',
    'scroll-triggered': 'scroll animated',
  },
};

export function getPatternTags(patterns: DetectedPatterns): readonly string[] {
  const tags: string[] = [];

  for (const [key, value] of Object.entries(patterns)) {
    const label = PATTERN_LABELS[key]?.[value] ?? value.replace(/-/g, ' ');
    tags.push(label);
  }

  return tags;
}

export function DesignSummary({ url, domain, screenshot, screenshotUrl, data, patterns, designTagline, designDescription }: DesignSummaryProps) {
  const tags = patterns ? getPatternTags(patterns) : [];
  const isDark = data?.meta.darkMode ?? false;
  const imgSrc = screenshotUrl ?? (screenshot ? `data:image/png;base64,${screenshot}` : null);

  const tagline = designTagline || `${isDark ? 'Dark' : 'Light'} ${patterns?.spacingStrategy === 'generous-luxury' ? 'Luxury' : 'Clean'} Design`;

  return (
    <section className="space-y-10">
      {/* Screenshot */}
      {imgSrc && (
        <div className="overflow-hidden rounded-lg border border-border">
          <img
            src={imgSrc}
            alt={`Screenshot of ${domain}`}
            className="w-full object-cover object-top"
            style={{ maxHeight: 300 }}
          />
        </div>
      )}

      <div className="space-y-8">
        {/* Domain + tagline on one line */}
        <div className="flex items-baseline gap-2.5">
          <h2 className="text-xl font-semibold tracking-tight text-foreground">{domain}</h2>
          {data && (
            <>
              <span className="text-sm text-muted-foreground/50">&middot;</span>
              <p className="text-sm font-normal tracking-tight text-muted-foreground">
                &ldquo;{tagline}&rdquo;
              </p>
            </>
          )}
        </div>

        {/* Description */}
        {data && (
          <p className="text-sm font-normal tracking-tight leading-relaxed text-foreground/80">
            {designDescription || (
              <>
                {data.meta.darkMode ? 'A dark-themed' : 'A light-themed'} design with{' '}
                {data.typography.fontFamilies.length > 1 ? 'multiple font families' : 'a single font family'},{' '}
                {data.colors.gradients.length > 0 ? 'gradient accents,' : ''}{' '}
                {data.radii.buttonRadius !== '0px' ? `${data.radii.buttonRadius} button radius` : 'sharp buttons'},{' '}
                and {data.layout.sectionCount} content sections.
                {data.animations.entrancePattern !== 'none' && ` Features ${data.animations.entrancePattern} entrance animations.`}
              </>
            )}
          </p>
        )}

        {/* URL */}
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-xs font-normal tracking-tight text-muted-foreground hover:text-foreground transition-colors"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          Visit site
        </a>
      </div>
    </section>
  );
}
