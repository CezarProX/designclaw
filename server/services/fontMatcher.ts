import type { Page } from 'puppeteer';
import { withHtmlPage } from './crawler.js';
import { googleFontsHref, pickSubstitute, type FontProfile, type FontSubstitute, type GlyphMetrics } from '../utils/fontMatch.js';
import type { ExtractedDesignData } from '../types.js';

/** Popular Google Fonts with a usable weight range: the pool stand-ins are picked from. */
const CANDIDATES = [
  // sans
  'Inter', 'Inter Tight', 'DM Sans', 'Manrope', 'Plus Jakarta Sans', 'Hanken Grotesk', 'Instrument Sans', 'Geist',
  'Figtree', 'Outfit', 'Sora', 'Space Grotesk', 'Work Sans', 'Public Sans', 'Schibsted Grotesk', 'Bricolage Grotesque',
  'Onest', 'Albert Sans', 'Urbanist', 'Lexend', 'Nunito Sans', 'Open Sans', 'Roboto', 'Montserrat', 'Archivo',
  'Roboto Condensed', 'Oswald', 'Source Sans 3', 'IBM Plex Sans', 'Poppins', 'Barlow Condensed',
  // serif
  'Source Serif 4', 'Newsreader', 'Fraunces', 'Playfair Display', 'Lora', 'Literata', 'EB Garamond', 'Libre Baskerville',
  // mono
  'JetBrains Mono', 'Geist Mono', 'Roboto Mono', 'IBM Plex Mono', 'Fira Code',
] as const;
const CANDIDATE_WEIGHTS = [300, 400, 500, 600, 700, 800];
const GENERIC = /^(serif|sans-serif|monospace|system-ui|ui-sans-serif|ui-serif|ui-monospace|-apple-system|blinkmacsystemfont|arial|helvetica|helvetica neue|times|times new roman|courier|courier new|segoe ui|sf pro display|sf pro text|inherit)$/i;

/**
 * Measure families already available to `page`. Runs in the page; fonts must be
 * loadable there (the live site for its own fonts, a Google Fonts page for candidates).
 */
async function measure(page: Page, wanted: ReadonlyArray<{ family: string; weights: readonly number[] }>): Promise<FontProfile[]> {
  return page.evaluate(async (list: Array<{ family: string; weights: number[] }>) => {
    // Measured at text size and drawn 6x larger: fonts with an optical-size axis
    // (Inter, Die Grotesk …) switch to a tighter display cut at big sizes, which
    // would make them look like a different family.
    const SIZE = 16;
    const SCALE = 6;
    const PANGRAM = 'the quick brown fox jumps over the lazy dog';
    const canvas = document.createElement('canvas');
    canvas.width = 2600;
    canvas.height = 200;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.scale(SCALE, SCALE);
    const out: Array<{ family: string; metrics: Array<{ weight: number; xHeight: number; capHeight: number; advance: number; iWidth: number; ink: number; mono: boolean }> }> = [];
    for (const { family, weights } of list) {
      const metrics = [];
      for (const weight of weights) {
        const font = `${weight} ${SIZE}px "${family}"`;
        try {
          const faces = await Promise.race([document.fonts.load(font, PANGRAM), new Promise<FontFace[]>((r) => setTimeout(() => r([]), 4000))]);
          // Not loadable here: measuring would silently describe the fallback font instead
          if (faces.length === 0 && !document.fonts.check(font)) continue;
        } catch { continue; }
        ctx.font = font;
        ctx.textBaseline = 'alphabetic';
        const x = ctx.measureText('x');
        const cap = ctx.measureText('H');
        const cI = ctx.measureText('I');
        const run = ctx.measureText(PANGRAM);
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width / SCALE, canvas.height / SCALE);
        ctx.fillStyle = '#000';
        ctx.fillText(PANGRAM, 2, 22);
        const w = Math.min(Math.ceil(run.width * SCALE) + 24, canvas.width);
        const px = ctx.getImageData(0, 0, w, canvas.height).data;
        let dark = 0;
        for (let i = 0; i < px.length; i += 4) if (px[i] < 128) dark++;
        metrics.push({
          weight,
          xHeight: x.actualBoundingBoxAscent / SIZE,
          capHeight: cap.actualBoundingBoxAscent / SIZE,
          advance: run.width / PANGRAM.length / SIZE,
          iWidth: (cI.actualBoundingBoxLeft + cI.actualBoundingBoxRight) / SIZE,
          ink: dark / (run.width * SCALE * SIZE * SCALE),
          mono: Math.abs(ctx.measureText('i').width - ctx.measureText('m').width) < 1,
        });
      }
      out.push({ family, metrics });
    }
    return out;
  }, wanted.map((w) => ({ family: w.family, weights: [...w.weights] }))) as Promise<FontProfile[]>;
}

let candidateProfiles: Promise<FontProfile[]> | null = null;

/** Candidate measurements are the same for every site: taken once per server run. */
function getCandidateProfiles(): Promise<FontProfile[]> {
  if (!candidateProfiles) {
    // One stylesheet per family and weight, so a weight a family lacks fails alone
    const links = CANDIDATES.flatMap((family) => CANDIDATE_WEIGHTS.map((w) => `<link rel="stylesheet" href="${googleFontsHref(family, [w])}">`)).join('');
    candidateProfiles = withHtmlPage(`<!doctype html><html><head>${links}</head><body></body></html>`, (page) =>
      measure(page, CANDIDATES.map((family) => ({ family, weights: CANDIDATE_WEIGHTS }))),
    ).then((profiles) => profiles.filter((p) => p.metrics.length > 0));
    candidateProfiles.catch(() => { candidateProfiles = null; });
  }
  return candidateProfiles;
}

/** Google serves static weights in steps of 100 (a site's 510 becomes 500). */
function hundred(weight: number): number {
  return Math.min(900, Math.max(100, Math.round(weight / 100) * 100));
}

async function isOnGoogleFonts(family: string): Promise<boolean> {
  try {
    const res = await fetch(googleFontsHref(family, []), { signal: AbortSignal.timeout(5000), headers: { 'User-Agent': 'Mozilla/5.0' } });
    // Unknown families still get a 200 with a generic stand-in kit ("/l/font?kit=…");
    // real ones are served from "/s/<family>/".
    return res.ok && (await res.text()).includes('fonts.gstatic.com/s/');
  } catch {
    return false;
  }
}

/** The site's real font families with the weights its text uses, most used first. */
function siteFamilies(data: ExtractedDesignData): Array<{ family: string; weights: number[] }> {
  const byFamily = new Map<string, Set<number>>();
  for (const entry of data.typography.scale) {
    const family = (entry.fontFamily ?? '').trim();
    if (!family || GENERIC.test(family)) continue;
    const weight = Math.round(parseFloat(entry.fontWeight) || 400);
    if (!byFamily.has(family)) byFamily.set(family, new Set());
    byFamily.get(family)!.add(weight);
  }
  return [...byFamily.entries()].slice(0, 3).map(([family, weights]) => ({ family, weights: [...new Set([...weights, 400])].sort((a, b) => a - b).slice(0, 6) }));
}

/**
 * For each font the site uses: is it on Google Fonts, and if not, which free
 * font is closest and which of its weights look as heavy as the site's.
 * Must be called while the site's page is open (its fonts are measured there).
 */
export async function planFonts(page: Page, data: ExtractedDesignData): Promise<FontSubstitute[]> {
  const families = siteFamilies(data);
  if (families.length === 0) return [];
  const plans: FontSubstitute[] = [];
  const toMatch: Array<{ family: string; weights: number[] }> = [];
  for (const f of families) {
    // "Inter Variable", "Airbnb Cereal VF", "sohne-var": the loadable name has no such suffix
    const plain = f.family.replace(/[\s-]*(variable|var|vf)$/i, '').trim();
    const google = (await isOnGoogleFonts(f.family)) ? f.family : plain !== f.family && plain.length > 2 && (await isOnGoogleFonts(plain)) ? plain : null;
    if (google) {
      plans.push({ original: f.family, onGoogleFonts: true, family: google, weights: Object.fromEntries(f.weights.map((w) => [String(w), hundred(w)])), href: googleFontsHref(google, f.weights.map(hundred)), distance: 0 });
    } else {
      toMatch.push(f);
    }
  }
  if (toMatch.length > 0) {
    const [siteProfiles, candidates] = await Promise.all([measure(page, toMatch), getCandidateProfiles()]);
    for (const profile of siteProfiles) {
      const pick = pickSubstitute(profile, candidates);
      if (pick) plans.push(pick);
    }
  }
  // Keep the site's own order (headings/body first)
  return families.map((f) => plans.find((p) => p.original === f.family)).filter((p): p is FontSubstitute => Boolean(p));
}
