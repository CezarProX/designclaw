import type { CSSProperties, ReactNode } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { getPatternTags } from '@/components/DesignSummary';
import { SampleProof } from '@/components/SampleProof';
import { ComponentPreview } from '@/components/ComponentPreview';
import { PaletteSection, TypeSection, ShapeSection, RulesSection } from '@/components/OverviewSections';
import { MotionSection } from '@/components/MotionSection';
import { resolveFont } from '@/hooks/use-font-loader';
import type { DesignKit, DetectedPatterns, EnrichedPalette, ExtractedDesignData } from '@/types/extraction';

interface ShowcaseProps {
  readonly extractionId: string | null;
  readonly url: string;
  readonly domain: string;
  readonly previewUrl: string | null;
  readonly data: ExtractedDesignData | null;
  readonly patterns: DetectedPatterns | null;
  readonly tagline: string | null;
  readonly description: string | null;
  readonly palette: EnrichedPalette | null;
  readonly kit: DesignKit | null;
  readonly sampleHtml: string | null;
}

const HEX = /^#[0-9a-f]{6}$/i;

/** The site's own strongest colour lights the top card. Only a plain hex is ever put into CSS. */
function ambientOf(palette: EnrichedPalette | null): string | null {
  const hex = [...(palette?.brand ?? []), ...(palette?.accent ?? [])].map((c) => c.hex).find((h) => HEX.test(h));
  return hex ?? null;
}

function identityFont(data: ExtractedDesignData): string {
  const stack = data.typography.fontFamilies[0];
  if (!stack) return 'system-ui, sans-serif';
  return `${resolveFont(stack.split(',')[0].replace(/['"]/g, '').trim(), stack)}, system-ui, sans-serif`;
}

/** Up to six of the site's colours, strongest first. Only plain hex values are used as CSS. */
function identityColours(palette: EnrichedPalette | null, data: ExtractedDesignData): string[] {
  const named = [...(palette?.brand ?? []), ...(palette?.accent ?? []), ...(palette?.neutrals ?? [])].map((c) => c.hex);
  const raw = named.length ? named : [...data.colors.accents, ...data.colors.backgrounds];
  return [...new Set(raw.filter((h) => HEX.test(h)))].slice(0, 6);
}

function Section({ title, lead, children }: { readonly title: string; readonly lead: string; readonly children: ReactNode }) {
  return (
    <section className="rs-section">
      <header className="rs-section-head">
        <h3>{title}</h3>
        <p>{lead}</p>
      </header>
      <div className="rs-section-body">{children}</div>
    </section>
  );
}

/** The overview: what the design is, shown with the site's own pieces before anyone reads a file. */
export function Showcase({ extractionId, url, domain, previewUrl, data, patterns, tagline, description, palette, kit, sampleHtml }: ShowcaseProps) {
  const ambient = ambientOf(palette);
  const tags = patterns ? getPatternTags(patterns).slice(0, 5) : [];
  return (
    <div className="rs-overview" style={ambient ? ({ '--rs-ambient': ambient } as CSSProperties) : undefined}>
      <section className="rs-intro">
        {previewUrl && (
          <a href={url} target="_blank" rel="noopener noreferrer" className="rs-shot" aria-label={`Open ${domain}`}>
            <img src={previewUrl} alt={`${domain}, as captured`} />
          </a>
        )}
        <div className="rs-intro-copy">
          <a href={url} target="_blank" rel="noopener noreferrer" className="rs-domain">{domain} <ArrowUpRight size={13} aria-hidden="true" /></a>
          <h2 className="rs-title">{tagline || domain}</h2>
          {description && <p className="rs-lead">{description}</p>}
          {tags.length > 0 && (
            <ul className="rs-chips">
              {tags.map((tag) => <li key={tag}>{tag}</li>)}
            </ul>
          )}
          {data && (
            <div className="rs-identity">
              <span className="rs-identity-aa" style={{ fontFamily: identityFont(data) }}>Aa</span>
              <span className="rs-identity-dots" aria-hidden="true">
                {identityColours(palette, data).map((hex, i) => <i key={`${hex}-${i}`} style={{ backgroundColor: hex }} />)}
              </span>
            </div>
          )}
        </div>
      </section>

      {data && (
        <>
          <Section title="Components" lead={`The real pieces of ${domain}, each on its own page colour. Hover the buttons.`}>
            <ComponentPreview data={data} />
          </Section>
          <Section title="Colours" lead="Every colour and what it is for. Click one to copy it.">
            <PaletteSection data={data} palette={palette} />
          </Section>
          <Section title="Typography" lead="The fonts and the scale, set in the site's own words.">
            <TypeSection data={data} />
          </Section>
          <Section title="Spacing and shape" lead="How round the corners are and how much room things get.">
            <ShapeSection data={data} />
          </Section>
          <Section title="Motion" lead="How the site moves and reacts. Try the demos.">
            <MotionSection data={data} />
          </Section>
          <Section title="Rules" lead="What keeps a page in this style, and what breaks it.">
            <RulesSection data={data} patterns={patterns} />
          </Section>
        </>
      )}

      <SampleProof extractionId={extractionId} domain={domain} initialHtml={sampleHtml} fromKit={Boolean(kit)} />
    </div>
  );
}
