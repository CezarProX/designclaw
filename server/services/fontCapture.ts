import type { Page } from 'puppeteer';

interface CapturedFont {
  readonly family: string;
  readonly dataUri: string;
  readonly weight: string;
  readonly style: string;
}

const MAX_FONT_FILES = 8;
const MAX_FONT_SIZE_BYTES = 500_000;

/**
 * Capture loaded font files as base64 data URIs from within the page context.
 *
 * Why this is needed:
 * - Proprietary fonts (sohne-var, etc.) are served from the site's CDN
 * - @font-face rules in cross-origin stylesheets can't be read via JS
 * - Font files have CORS restrictions that block loading from other origins
 * - But within Puppeteer's page context, we're ON the site's origin, so fetch() works
 *
 * Returns @font-face CSS rules with embedded data URIs that work from any origin.
 */
export async function captureFontFiles(page: Page): Promise<readonly CapturedFont[]> {
  return page.evaluate(async (maxFiles: number, maxSize: number) => {
    const results: Array<{ family: string; dataUri: string; weight: string; style: string }> = [];

    // 1. Get all font file URLs from performance entries
    const fontEntries = performance.getEntriesByType('resource')
      .filter((r) => /\.(woff2?|ttf|otf)(\?|$)/i.test(r.name))
      .slice(0, maxFiles * 2); // over-fetch to allow filtering

    if (fontEntries.length === 0) return results;

    // 2. Build a map of URL → font metadata from document.fonts
    const fontFaceMap = new Map<string, { family: string; weight: string; style: string }>();

    // Try to match loaded FontFace objects to URLs
    // The FontFace API doesn't expose URLs directly, so we match via stylesheet rules
    const knownFamilies = new Set<string>();
    for (const face of document.fonts) {
      if (face.status === 'loaded') {
        knownFamilies.add(face.family.replace(/['"]/g, ''));
      }
    }

    // Try to read @font-face rules from accessible stylesheets
    const sheets: CSSStyleSheet[] = [
      ...Array.from(document.styleSheets),
      ...((window as unknown as { __dcExtraSheets?: CSSStyleSheet[] }).__dcExtraSheets || []),
    ];
    for (const sheet of sheets) {
      try {
        for (const rule of sheet.cssRules) {
          if (rule instanceof CSSFontFaceRule) {
            const familyMatch = rule.cssText.match(/font-family:\s*['"]?([^'";]+)/);
            const weightMatch = rule.cssText.match(/font-weight:\s*([^;]+)/);
            const styleMatch = rule.cssText.match(/font-style:\s*([^;]+)/);
            const urlMatch = rule.cssText.match(/url\(\s*['"]?([^'")]+)['"]?\s*\)/);

            if (familyMatch && urlMatch) {
              const base = sheet.href || (sheet as CSSStyleSheet & { __dcBase?: string }).__dcBase || location.href;
              let absolute = urlMatch[1];
              try { absolute = new URL(urlMatch[1], base).href; } catch { /* keep raw */ }
              fontFaceMap.set(absolute, {
                family: familyMatch[1].trim(),
                weight: weightMatch?.[1]?.trim() || '400',
                style: styleMatch?.[1]?.trim() || 'normal',
              });
            }
          }
        }
      } catch {
        // Cross-origin — this is expected and exactly why we need this capture step
      }
    }

    // 3. For URLs we couldn't match via stylesheet rules, try fuzzy matching by family name
    const unmatchedUrls = fontEntries
      .map((e) => e.name)
      .filter((url) => !fontFaceMap.has(url));

    for (const url of unmatchedUrls) {
      const urlLower = url.toLowerCase();
      for (const family of knownFamilies) {
        // Check if the font family name appears in the URL path
        const familySlug = family.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (familySlug && urlLower.includes(familySlug)) {
          fontFaceMap.set(url, { family, weight: '400', style: 'normal' });
          break;
        }
      }
    }

    // 4. Fetch each font file and convert to base64 data URI
    const seenFamilies = new Set<string>();

    for (const entry of fontEntries) {
      if (results.length >= maxFiles) break;

      const meta = fontFaceMap.get(entry.name);
      if (!meta) continue;

      // Prefer one file per family (first match wins)
      const familyKey = `${meta.family}-${meta.weight}`;
      if (seenFamilies.has(familyKey)) continue;

      try {
        const resp = await fetch(entry.name);
        if (!resp.ok) continue;

        const blob = await resp.blob();
        if (blob.size > maxSize) continue;

        // Convert to base64 data URI
        const dataUri: string = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });

        if (dataUri) {
          results.push({
            family: meta.family,
            dataUri,
            weight: meta.weight,
            style: meta.style,
          });
          seenFamilies.add(familyKey);
        }
      } catch {
        // Fetch failed — font might have strict CORS even from same origin
      }
    }

    return results;
  }, MAX_FONT_FILES, MAX_FONT_SIZE_BYTES);
}

/**
 * Convert captured fonts into @font-face CSS rules with data URIs.
 * These can be injected as a <style> tag to load fonts from any origin.
 */
export function buildFontFaceRules(fonts: readonly CapturedFont[]): string[] {
  return fonts.map((f) => {
    const format = f.dataUri.includes('woff2') ? 'woff2'
      : f.dataUri.includes('woff') ? 'woff'
      : f.dataUri.includes('truetype') || f.dataUri.includes('ttf') ? 'truetype'
      : 'woff2';
    return `@font-face { font-family: "${f.family}"; src: url(${f.dataUri}) format("${format}"); font-weight: ${f.weight}; font-style: ${f.style}; font-display: swap; }`;
  });
}
