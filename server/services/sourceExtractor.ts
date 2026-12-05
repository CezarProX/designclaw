import type { Page } from 'puppeteer';
import { validateUrlSafety } from '../middleware/security.js';

/**
 * Extract all CSS from the page — inline <style> tags and same-origin stylesheets.
 * Cross-origin stylesheets are flagged for server-side fetching.
 */
export async function extractSourceCSS(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const sheets: string[] = [];

    // 1. Inline <style> tags
    document.querySelectorAll('style').forEach((el) => {
      if (el.textContent) {
        sheets.push(el.textContent);
      }
    });

    // 2. Linked stylesheets (same-origin only — cross-origin will throw)
    for (const sheet of document.styleSheets) {
      try {
        const rules = Array.from(sheet.cssRules).map((r) => r.cssText);
        sheets.push(rules.join('\n'));
      } catch {
        // Cross-origin stylesheet — log the URL so we can fetch it server-side
        if (sheet.href) {
          sheets.push(`/* CROSS-ORIGIN: ${sheet.href} */`);
        }
      }
    }

    return sheets;
  });
}

/**
 * Fetch cross-origin stylesheets that the browser couldn't read due to CORS.
 */
export async function fetchCrossOriginCSS(urls: string[]): Promise<string[]> {
  const results: string[] = [];
  const uniqueUrls = [...new Set(urls)];

  for (const url of uniqueUrls) {
    try {
      const safety = await validateUrlSafety(url);
      if (!safety.valid) continue;

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);

      const res = await fetch(url, {
        signal: controller.signal,
        redirect: 'manual',
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; DesignClaw/1.0)',
        },
      });

      clearTimeout(timeout);

      if (res.ok) {
        const contentType = res.headers.get('content-type')?.toLowerCase() || '';
        if (contentType && !contentType.includes('text/css')) continue;

        const text = await res.text();
        results.push(text);
      }
    } catch {
      // Skip unreachable sheets
    }
  }

  return results;
}

export interface CollectedStylesheets {
  /** Stylesheet texts in document order (inline, same-origin and cross-origin). */
  readonly sheets: readonly string[];
  /** Every class name present in the DOM, for relevance filtering. */
  readonly usedClasses: readonly string[];
}

/**
 * Collect all CSS that applies to the page — each stylesheet once.
 *
 * Readable sheets (inline <style>, same-origin, adopted) are serialized from the
 * CSSOM. Cross-origin sheets (CDNs: Webflow, Framer, Shopify, Stripe …) can't be
 * read in the page, so their bodies come from the network responses the crawler
 * captured, with a server-side fetch as last resort. Those bodies are also
 * registered in the page as non-applied constructable sheets
 * (window.__dcExtraSheets) so the computed-style pass can read their :hover,
 * :focus, @keyframes and @font-face rules.
 */
export async function collectStylesheets(
  page: Page,
  captured: ReadonlyMap<string, string>,
): Promise<CollectedStylesheets> {
  const inPage = await page.evaluate(() => {
    const entries: Array<{ href: string | null; text: string | null }> = [];
    const all = [...Array.from(document.styleSheets), ...Array.from(document.adoptedStyleSheets || [])];
    for (const sheet of all) {
      try {
        entries.push({ href: sheet.href, text: Array.from(sheet.cssRules).map((r) => r.cssText).join('\n') });
      } catch {
        entries.push({ href: sheet.href, text: null });
      }
    }
    const classes = new Set<string>();
    document.querySelectorAll('[class]').forEach((el) => {
      if (typeof el.className === 'string') el.className.split(/\s+/).forEach((c) => c && classes.add(c));
      else el.classList.forEach((c) => classes.add(c));
    });
    return { entries, usedClasses: [...classes].slice(0, 5000) };
  });

  const missing = inPage.entries
    .filter((e) => e.text === null && e.href && !captured.has(e.href))
    .map((e) => e.href as string);
  const fetched = missing.length > 0 ? await fetchCrossOriginCSSByUrl(missing) : new Map<string, string>();

  const sheets: string[] = [];
  const crossOrigin: Array<{ href: string; text: string }> = [];
  for (const entry of inPage.entries) {
    if (entry.text !== null) {
      if (entry.text) sheets.push(entry.text);
      continue;
    }
    const text = entry.href ? captured.get(entry.href) ?? fetched.get(entry.href) : undefined;
    if (text && entry.href) {
      sheets.push(text);
      crossOrigin.push({ href: entry.href, text });
    }
  }

  if (crossOrigin.length > 0) {
    await page.evaluate((list: Array<{ href: string; text: string }>) => {
      const extra: CSSStyleSheet[] = [];
      for (const { href, text } of list) {
        try {
          const sheet = new CSSStyleSheet({ baseURL: href } as CSSStyleSheetInit);
          sheet.replaceSync(text);
          (sheet as CSSStyleSheet & { __dcBase?: string }).__dcBase = href;
          extra.push(sheet);
        } catch { /* unparsable sheet */ }
      }
      (window as unknown as { __dcExtraSheets?: CSSStyleSheet[] }).__dcExtraSheets = extra;
    }, crossOrigin).catch(() => undefined);
  }

  return { sheets, usedClasses: inPage.usedClasses };
}

async function fetchCrossOriginCSSByUrl(urls: readonly string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const url of [...new Set(urls)].slice(0, 20)) {
    const [text] = await fetchCrossOriginCSS([url]);
    if (text) out.set(url, text);
  }
  return out;
}
