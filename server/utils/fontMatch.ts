/**
 * Picks a freely available stand-in for a site's (often proprietary) font and
 * maps the site's weights onto it, from glyph measurements taken in a browser.
 * Pure: the measuring lives in services/fontMatcher.ts.
 *
 * Why: a page built from the skill cannot load "sohne-var" or "Die Grotesk".
 * It falls back to a system font, and a weight that is right for the original
 * (Stripe's 300) renders hairline-thin on the fallback.
 */

/** Measurements of one family at one weight, all relative to the font size. */
export interface GlyphMetrics {
  readonly weight: number;
  /** x-height */
  readonly xHeight: number;
  readonly capHeight: number;
  /** Average advance per character of a lowercase pangram */
  readonly advance: number;
  /** Ink width of a capital I: ~0.1 for sans, ~0.3 for serif */
  readonly iWidth: number;
  /** Share of dark pixels in a rendered pangram: how heavy the weight looks */
  readonly ink: number;
  readonly mono: boolean;
}

export interface FontProfile {
  readonly family: string;
  readonly metrics: readonly GlyphMetrics[];
}

export interface FontSubstitute {
  /** Family name as the site declares it */
  readonly original: string;
  /** True when the original itself can be loaded from Google Fonts */
  readonly onGoogleFonts: boolean;
  /** Family to load from Google Fonts (the original when it is there) */
  readonly family: string;
  /** site weight → weight of `family` that looks as heavy */
  readonly weights: Readonly<Record<string, number>>;
  /** Ready-to-paste stylesheet URL */
  readonly href: string;
  /** 0 = identical proportions; above ~0.12 the stand-in is only a rough match */
  readonly distance: number;
}

function nearest(metrics: readonly GlyphMetrics[], weight: number): GlyphMetrics | null {
  return metrics.reduce<GlyphMetrics | null>((best, m) => (!best || Math.abs(m.weight - weight) < Math.abs(best.weight - weight) ? m : best), null);
}

/** How different two fonts' proportions are, compared at their regular weight. */
export function shapeDistance(a: FontProfile, b: FontProfile): number {
  const x = nearest(a.metrics, 400);
  const y = nearest(b.metrics, 400);
  if (!x || !y) return Infinity;
  if (x.mono !== y.mono) return 10;
  // A serif standing in for a sans (or the reverse) is the worst mismatch a reader sees
  const serifPenalty = (x.iWidth > 0.2) !== (y.iWidth > 0.2) ? 1 : 0;
  return serifPenalty
    + Math.abs(x.xHeight - y.xHeight) * 3
    + Math.abs(x.capHeight - y.capHeight)
    + Math.abs(x.advance - y.advance) * 4
    + Math.abs(x.iWidth - y.iWidth) * 2;
}

/** For each weight the site uses, the stand-in weight whose ink density is closest. */
export function mapWeights(site: FontProfile, standIn: FontProfile): Record<string, number> {
  const out: Record<string, number> = {};
  for (const m of site.metrics) {
    const best = standIn.metrics.reduce((a, b) => (Math.abs(b.ink - m.ink) < Math.abs(a.ink - m.ink) ? b : a));
    out[String(m.weight)] = best.weight;
  }
  return out;
}

export function googleFontsHref(family: string, weights: readonly number[]): string {
  const list = [...new Set(weights)].sort((a, b) => a - b);
  const name = family.trim().replace(/\s+/g, '+');
  return `https://fonts.googleapis.com/css2?family=${name}${list.length ? `:wght@${list.join(';')}` : ''}&display=swap`;
}

export function pickSubstitute(site: FontProfile, candidates: readonly FontProfile[]): FontSubstitute | null {
  const usable = candidates.filter((c) => c.metrics.length > 0);
  if (site.metrics.length === 0 || usable.length === 0) return null;
  const ranked = usable.map((c) => ({ c, d: shapeDistance(site, c) })).sort((a, b) => a.d - b.d);
  const { c: best, d } = ranked[0];
  const weights = mapWeights(site, best);
  return {
    original: site.family,
    onGoogleFonts: false,
    family: best.family,
    weights,
    href: googleFontsHref(best.family, Object.values(weights)),
    distance: Math.round(d * 1000) / 1000,
  };
}
