/**
 * The design kit is a small set of named text files written by the model from an
 * untrusted website. The names come from model output, so only a fixed set of
 * shapes is ever accepted: nothing here can name a path outside the kit.
 */

export type KitFiles = Readonly<Record<string, string>>;

const SECTION_FILE = /^sections\/[a-z0-9][a-z0-9-]{0,40}\.html$/;
const FIXED_FILES = ['SKILL.md', 'kit.css', 'components.html'] as const;
const MAX_FILES = 16;
const MAX_FILE_CHARS = 200_000;

export const REQUIRED_KIT_FILES: readonly string[] = FIXED_FILES;

export function isKitFileName(name: string): boolean {
  return (FIXED_FILES as readonly string[]).includes(name) || SECTION_FILE.test(name);
}

function cleanBody(body: string): string {
  return `${body.replace(/^\n+/, '').replace(/^```[a-z]*\n/, '').replace(/\s*```\s*$/, '').trimEnd()}\n`;
}

/** Split "=== FILE: path ===" delimited model output into whitelisted files. */
export function parseKitFiles(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  const parts = raw.split(/^=== FILE: (.+?) ===[ \t]*$/m);
  for (let i = 1; i < parts.length && Object.keys(out).length < MAX_FILES; i += 2) {
    const name = parts[i].trim();
    const body = cleanBody(parts[i + 1] ?? '');
    if (!isKitFileName(name) || body.trim() === '' || body.length > MAX_FILE_CHARS) continue;
    out[name] = body;
  }
  return out;
}

/**
 * The kit's .html files are opened from disk by the user and copied by their AI, and they were
 * written by a model looking at an untrusted site: they are style templates, never code to run.
 */
export function sanitizeKitFiles(files: KitFiles, strip: (html: string) => string): Record<string, string> {
  return Object.fromEntries(Object.entries(files).map(([name, body]) => [name, name.endsWith('.html') ? strip(body) : body]));
}

/** SKILL.md first, then the stylesheet, the gallery, and the sections with nav first and footer last. */
export function sortKitFileNames(names: readonly string[]): string[] {
  const rank = (name: string): number => {
    const fixed = (FIXED_FILES as readonly string[]).indexOf(name);
    if (fixed !== -1) return fixed;
    if (name === 'sections/nav.html') return 10;
    if (name === 'sections/hero.html') return 11;
    if (name === 'sections/footer.html') return 99;
    return 50;
  };
  return [...names].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

/**
 * Replace the kit's `<link href="kit.css">` with the stylesheet itself, so a page
 * renders on its own inside a sandboxed iframe (where a relative URL cannot load).
 */
export function inlineKitCss(html: string, css: string): string {
  const style = `<style>${css.replace(/<\/style/gi, '<\\/style')}</style>`;
  const link = /<link\b[^>]*href\s*=\s*["']?(?:\.\/)?kit\.css["']?[^>]*>/i;
  if (link.test(html)) return html.replace(link, () => style);
  if (/<head[^>]*>/i.test(html)) return html.replace(/<head[^>]*>/i, (m) => `${m}${style}`);
  if (/<html[^>]*>/i.test(html)) return html.replace(/<html[^>]*>/i, (m) => `${m}<head>${style}</head>`);
  return `<!doctype html><html><head>${style}</head><body>${html}</body></html>`;
}

/** Everything an AI needs from the kit, as one text block (the gallery is for people, so it is left out). */
export function kitAsPrompt(files: KitFiles): string {
  return sortKitFileNames(Object.keys(files))
    .filter((name) => name !== 'components.html')
    .map((name) => `=== FILE: ${name} ===\n${files[name]}`)
    .join('\n\n');
}

/**
 * Kits often hide content until a script reveals it (`.fade-up { opacity: 0 }` plus
 * `.fade-up.is-visible { opacity: 1 }`). Previews run with no scripts at all, so such
 * elements would stay invisible: give them their visible class in the markup.
 */
export function revealWithoutScripts(html: string, css: string): string {
  const pairs: Array<[string, string]> = [];
  for (const m of css.matchAll(/(?:^|[}\s,])\.([\w-]+)\s*\{[^{}]*\bopacity:\s*0\s*[;}]/g)) {
    const hidden = m[1];
    const shown = css.match(new RegExp(`\\.${hidden}\\.([\\w-]+)\\s*\\{[^{}]*\\bopacity:\\s*1\\b`));
    if (shown && !pairs.some(([h]) => h === hidden)) pairs.push([hidden, shown[1]]);
  }
  if (pairs.length === 0) return html;
  return html.replace(/\bclass\s*=\s*"([^"]*)"/g, (attr, value: string) => {
    const classes = value.split(/\s+/).filter(Boolean);
    const extra = pairs.filter(([hidden, shown]) => classes.includes(hidden) && !classes.includes(shown)).map(([, shown]) => shown);
    return extra.length ? `class="${[...classes, ...extra].join(' ')}"` : attr;
  });
}
