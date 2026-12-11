/**
 * The sample is model-written HTML derived from an untrusted website. It is only
 * ever rendered inside a fully sandboxed iframe, and this module additionally
 * strips anything executable and pins a CSP that allows inline styles, data
 * images and Google Fonts — nothing else.
 */
const CSP = "default-src 'none'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com data:; img-src data:";

export function extractHtmlDocument(raw: string): string | null {
  const text = raw.replace(/^\s*```(?:html)?\s*/i, '').replace(/\s*```\s*$/i, '');
  const start = text.search(/<!doctype html|<html[\s>]/i);
  if (start === -1) return null;
  const end = text.toLowerCase().lastIndexOf('</html>');
  return (end === -1 ? text.slice(start) : text.slice(start, end + '</html>'.length)).trim();
}

/** Remove everything executable: scripts, embedded frames/objects, inline handlers, javascript: URLs. */
export function stripActiveContent(html: string): string {
  return html
    .replace(/<script\b[\s\S]*?<\/script\s*>/gi, '')
    .replace(/<script\b[^>]*>/gi, '')
    .replace(/<(iframe|object|embed|base|meta)\b[^>]*>(?:[\s\S]*?<\/\1\s*>)?/gi, (tag) => (/^<meta\b[^>]*charset/i.test(tag) || /^<meta\b[^>]*viewport/i.test(tag) ? tag : ''))
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src|action)\s*=\s*(["']?)\s*javascript:[^"'\s>]*\2/gi, '$1="#"');
}

/**
 * Make a model-written document safe and faithful to render:
 * no scripts, a strict CSP, and the site's captured fonts injected.
 */
export function prepareSampleHtml(raw: string, fontCss = ''): string | null {
  const doc = extractHtmlDocument(raw);
  if (!doc) return null;
  const clean = stripActiveContent(doc);
  const safeFontCss = fontCss.replace(/<\/style/gi, '');
  const inject = `<meta http-equiv="Content-Security-Policy" content="${CSP}">${safeFontCss ? `<style>${safeFontCss}</style>` : ''}`;
  if (/<head[^>]*>/i.test(clean)) return clean.replace(/<head[^>]*>/i, (m) => `${m}${inject}`);
  return clean.replace(/<html[^>]*>/i, (m) => `${m}<head>${inject}</head>`);
}
