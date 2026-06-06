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
