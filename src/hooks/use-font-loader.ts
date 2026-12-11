import { useEffect, useRef, useMemo } from 'react';
import type { ExtractedDesignData } from '@/types/extraction';

// ── System font aliases ──
// Fonts that can't be loaded remotely — map to CSS system font stacks

const SYSTEM_FONT_MAP: Record<string, string> = {
  'sf pro': '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  'sf pro text': '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  'sf pro display': '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  'sf pro rounded': '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  'sf mono': 'ui-monospace, "SF Mono", "Cascadia Code", "Segoe UI Mono", Menlo, Consolas, monospace',
  'sf compact': '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  'new york': 'ui-serif, Georgia, Cambria, "Times New Roman", Times, serif',
  'segoe ui': '"Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, Helvetica, Arial, sans-serif',
  'roboto': 'Roboto, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif',
  'arial': 'Arial, Helvetica, sans-serif',
  'helvetica': 'Helvetica, Arial, sans-serif',
  'helvetica neue': '"Helvetica Neue", Helvetica, Arial, sans-serif',
};

function isSystemFont(name: string): boolean {
  return name.toLowerCase() in SYSTEM_FONT_MAP;
}

function getSystemFontStack(name: string): string | null {
  return SYSTEM_FONT_MAP[name.toLowerCase()] ?? null;
}

// ── Font name extraction ──

function extractPrimaryFontName(fontStack: string): string | null {
  const clean = fontStack.replace(/['"]/g, '').split(',')[0].trim();
  if (
    !clean ||
    clean === 'inherit' ||
    clean === 'initial' ||
    /^(serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-serif|ui-sans-serif|-apple-system|BlinkMacSystemFont)$/i.test(clean)
  ) {
    return null;
  }
  return clean;
}

function collectAllFonts(data: ExtractedDesignData): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  const add = (raw: string) => {
    const name = extractPrimaryFontName(raw);
    if (name && !seen.has(name.toLowerCase())) {
      seen.add(name.toLowerCase());
      result.push(name);
    }
  };

  for (const f of data.typography.fontFamilies) add(f);
  for (const entry of data.typography.scale) {
    if (entry.fontFamily) add(entry.fontFamily);
  }
  for (const btn of data.components.buttons) {
    if (btn.fontFamily) add(btn.fontFamily);
  }

  return result;
}

// ── @font-face parsing ──

function extractFontFaceUrls(cssText: string): string[] {
  const urls: string[] = [];
  const urlRegex = /url\(\s*['"]?([^'")]+)['"]?\s*\)/g;
  let match: RegExpExecArray | null;
  while ((match = urlRegex.exec(cssText)) !== null) {
    const url = match[1];
    if (url.startsWith('http') || url.startsWith('//') || url.startsWith('data:')) {
      urls.push(url.startsWith('//') ? `https:${url}` : url);
    }
  }
  return urls;
}

function extractFontFaceFamily(cssText: string): string | null {
  const match = cssText.match(/font-family\s*:\s*['"]?([^'";]+)['"]?\s*[;}]/);
  return match ? match[1].trim() : null;
}

const LOADED_STYLE_ID = '__designclaw-fonts';

/**
 * Build a CSS font-family value that will actually work for a given font name.
 * Handles system fonts, captured fonts, and web fonts.
 */
export function resolveFont(name: string | undefined, fallbackStack?: string): string {
  if (!name) return fallbackStack ?? 'sans-serif';

  const clean = name.replace(/['"]/g, '').trim();
  if (!clean) return fallbackStack ?? 'sans-serif';

  // Check system font map first
  const systemStack = getSystemFontStack(clean);
  if (systemStack) return systemStack;

  // For web fonts: wrap in quotes and add generic fallback
  return `"${clean}", ${fallbackStack ?? 'sans-serif'}`;
}

/**
 * Load fonts from extracted data.
 * Priority order:
 * 1. Captured @font-face rules with data URIs (works everywhere)
 * 2. @font-face rules with original URLs (may be CORS-blocked)
 * 3. Google Fonts API (for public fonts)
 * 4. System font fallback (for proprietary fonts)
 */
export function useFontLoader(data: ExtractedDesignData) {
  const initialized = useRef(false);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    const { fontSources } = data.typography;
    const allFonts = collectAllFonts(data);
    if (!fontSources?.length && !allFonts.length) return;

    const cleanupIds: string[] = [];
    const loadedFaces: FontFace[] = [];

    // Strategy 1: Inject captured @font-face rules (data URIs = works from any origin)
    if (!document.getElementById(LOADED_STYLE_ID)) {
      const fontFaceRules = fontSources.filter((s) => s.includes('@font-face'));
      if (fontFaceRules.length > 0) {
        const style = document.createElement('style');
        style.id = LOADED_STYLE_ID;
        style.textContent = fontFaceRules.join('\n');
        document.head.appendChild(style);
        cleanupIds.push(LOADED_STYLE_ID);
      }
    }

    // Strategy 2: Try FontFace API with URLs from @font-face rules
    for (const source of fontSources) {
      if (!source.includes('@font-face')) continue;
      const family = extractFontFaceFamily(source);
      const urls = extractFontFaceUrls(source);
      if (!family || urls.length === 0) continue;

      for (const url of urls) {
        try {
          // Carry the rule's own style and weight: without them an italic file registers as the upright face
          const face = new FontFace(family, `url(${url})`, {
            style: source.match(/font-style\s*:\s*([^;}]+)/)?.[1].trim() ?? 'normal',
            weight: source.match(/font-weight\s*:\s*([^;}]+)/)?.[1].trim() ?? 'normal',
          });
          document.fonts.add(face);
          face.load().catch(() => {});
          loadedFaces.push(face);
        } catch {
          // CORS or format error
        }
      }
    }

    // Strategy 3: Google Fonts links from fontSources
    for (const source of fontSources) {
      if (!source.startsWith('http') || !source.includes('fonts.googleapis')) continue;
      const id = `font-google-${source.slice(-20).replace(/\W/g, '')}`;
      if (document.getElementById(id)) continue;
      const link = document.createElement('link');
      link.id = id;
      link.rel = 'stylesheet';
      link.href = source;
      document.head.appendChild(link);
      cleanupIds.push(id);
    }

    // Strategy 4: Try Google Fonts by name — skip system/proprietary fonts
    for (const family of allFonts) {
      if (isSystemFont(family)) continue;

      // Skip if already available locally
      try {
        if (document.fonts.check(`16px "${family}"`)) continue;
      } catch {
        // fonts.check can throw for invalid font names
      }

      const id = `font-preview-${family.replace(/\s+/g, '-')}`;
      if (document.getElementById(id)) continue;
      const link = document.createElement('link');
      link.id = id;
      link.rel = 'stylesheet';
      link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family)}:ital,wght@0,300;0,400;0,500;0,600;0,700;0,800;0,900;1,400;1,700&display=swap`;
      document.head.appendChild(link);
      cleanupIds.push(id);
    }

    return () => {
      for (const face of loadedFaces) document.fonts.delete(face);
      for (const id of cleanupIds) document.getElementById(id)?.remove();
      initialized.current = false;
    };
  }, [data]);
}

/**
 * Returns a resolved font stack for the primary font in the extraction data.
 * Use this in components that need to render extracted text.
 */
export function usePrimaryFontStack(data: ExtractedDesignData): string {
  return useMemo(() => {
    const primary = data.typography.fontFamilies[0];
    if (!primary) return 'sans-serif';
    const name = primary.split(',')[0].replace(/['"]/g, '').trim();
    return resolveFont(name, primary);
  }, [data.typography.fontFamilies]);
}
