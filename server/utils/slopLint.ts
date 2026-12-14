/**
 * Detects the visual and verbal defaults that make a page read as "AI-made"
 * ("slop"): the indigo-to-purple gradient, gradient text, coloured glows,
 * emoji icons, hype copy. Works on the HTML a model wrote, so it can be
 * rejected and rebuilt before anyone sees it.
 *
 * The tells are adapted from "unslop" by Damir Sokolovsky (@heydamir),
 * CC BY 4.0 (github.com/heydamir/unslop, references/signs.md), and from
 * tasteskill by leonxlnx (github.com/leonxlnx/taste-skill: house rules, the
 * "Never" list and references/copy-tells.md), plus refero's anti-ai-slop
 * reference. Reworded and turned into checks; keep this credit.
 *
 * Colours that belong to the design system being followed are passed in as
 * `allowed` and never flagged: a site whose own brand is violet stays violet.
 */

export interface SlopFinding {
  readonly rule: string;
  readonly detail: string;
}

type Rgb = [number, number, number];

const NAMED: Record<string, Rgb> = {
  purple: [128, 0, 128], violet: [238, 130, 238], indigo: [75, 0, 130], magenta: [255, 0, 255], fuchsia: [255, 0, 255],
  rebeccapurple: [102, 51, 153], blueviolet: [138, 43, 226], mediumpurple: [147, 112, 219], orchid: [218, 112, 214],
  plum: [221, 160, 221], lavender: [230, 230, 250], slateblue: [106, 90, 205], mediumslateblue: [123, 104, 238],
  darkviolet: [148, 0, 211], darkorchid: [153, 50, 204], mediumorchid: [186, 85, 211], hotpink: [255, 105, 180], deeppink: [255, 20, 147],
};

function hslToRgb(h: number, s: number, l: number): Rgb {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}

/** Every colour literal in a chunk of CSS/HTML, as RGB. */
export function colorsIn(text: string): Array<{ raw: string; rgb: Rgb }> {
  const out: Array<{ raw: string; rgb: Rgb }> = [];
  for (const m of text.matchAll(/#([0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b/gi)) {
    let h = m[1];
    if (h.length <= 4) h = h.slice(0, 3).split('').map((c) => c + c).join('');
    out.push({ raw: m[0], rgb: [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)] });
  }
  for (const m of text.matchAll(/rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/gi)) out.push({ raw: m[0], rgb: [Number(m[1]), Number(m[2]), Number(m[3])] });
  for (const m of text.matchAll(/hsla?\(\s*([\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%/gi)) out.push({ raw: m[0], rgb: hslToRgb(Number(m[1]) % 360, Number(m[2]) / 100, Number(m[3]) / 100) });
  for (const m of text.matchAll(/:\s*(?:[^;{}]*\s)?(purple|violet|indigo|magenta|fuchsia|rebeccapurple|blueviolet|mediumpurple|orchid|plum|lavender|slateblue|mediumslateblue|darkviolet|darkorchid|mediumorchid|hotpink|deeppink)\b/gi)) {
    out.push({ raw: m[1], rgb: NAMED[m[1].toLowerCase()] });
  }
  return out;
}

export function hueSat([r, g, b]: Rgb): { hue: number; sat: number; light: number } {
  const [rn, gn, bn] = [r / 255, g / 255, b / 255];
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  const light = (max + min) / 2;
  if (d === 0) return { hue: 0, sat: 0, light };
  const sat = d / (1 - Math.abs(2 * light - 1));
  let hue = max === rn ? ((gn - bn) / d) % 6 : max === gn ? (bn - rn) / d + 2 : (rn - gn) / d + 4;
  hue *= 60;
  return { hue: hue < 0 ? hue + 360 : hue, sat, light };
}

/** Indigo, violet, purple, magenta: the default "AI" hue family. */
export function isSlopHue(rgb: Rgb): boolean {
  const { hue, sat, light } = hueSat(rgb);
  return sat >= 0.25 && light > 0.2 && light < 0.95 && hue >= 235 && hue <= 340;
}

function near(a: Rgb, b: Rgb): boolean {
  return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) <= 24;
}

/** Words that stand in for a fact ("seamless" for the setup steps, "powerful" for the figure). */
const HYPE = /\b(supercharge|turbocharge|seamless(?:ly)?|unlock|unleash|revolutioni[sz]e|revolutionary|transformative|game[- ]chang(?:ing|er)|ai[- ]powered|empower|harness|leverage|elevate|effortless(?:ly)?|next[- ](?:generation|level)|cutting[- ]edge|state[- ]of[- ]the[- ]art|world[- ]class|best[- ]in[- ]class|holistic|synergy|reimagine|robust|unparalleled|unrivalled|delve|tapestry|testament to|myriad|plethora|meticulous|paradigm)\b/gi;
/** Lines that fit any business. */
const STOCK = /in today'?s fast[- ]paced world|unlock the power of|the future of [\w ]+ is here|say goodbye to|whether you'?re [\w ]+ or |join (?:thousands|millions) of|trusted by (?:teams|thousands|millions|[\d,.]+\+?k? )|loved by [\d,.]+|imagine a world where|ready to transform your|look no further|one[- ]stop shop|made simple\b|at your fingertips|in just a few clicks|it'?s not just an? [\w ]+, it'?s|let that sink in|welcome back, /gi;
/** A template or a chat pasted into the page. */
const RESIDUE = /lorem ipsum|\{\{[^}]+\}\}|\[(?:company|your|product|x|name|need)[^\]]*\]|\bjane doe\b|\bjohn doe\b|\bacme\b|certainly!|i hope this helps|coming soon/gi;
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2728}\u{2B50}\u{26A1}\u{1F680}]/gu;

export interface SlopLintOptions {
  /** Colours of the design system being followed (kit tokens, measured site colours). */
  readonly allowedColors?: readonly string[];
}

export function lintSlop(html: string, options: SlopLintOptions = {}): SlopFinding[] {
  const findings: SlopFinding[] = [];
  const allowed = colorsIn((options.allowedColors ?? []).join(' ; ')).map((c) => c.rgb);
  const isAllowed = (rgb: Rgb) => allowed.some((a) => near(a, rgb));
  const text = html.replace(/<!--[\s\S]*?-->/g, '');

  const violet = [...new Set(colorsIn(text).filter((c) => isSlopHue(c.rgb) && !isAllowed(c.rgb)).map((c) => c.raw.toLowerCase()))];
  if (violet.length > 0) {
    findings.push({ rule: 'violet', detail: `Indigo / violet / purple / magenta colours that are not part of the design system: ${violet.slice(0, 8).join(', ')}. Replace each with a kit token, or with a hue outside 235-340° that the product has a reason to use.` });
  }

  for (const g of text.matchAll(/(?:linear|radial|conic)-gradient\(([^;{}]*)/gi)) {
    const stops = colorsIn(g[1]).map((c) => hueSat(c.rgb)).filter((c) => c.sat >= 0.3 && c.light > 0.15 && c.light < 0.9);
    const spread = stops.some((a) => stops.some((b) => { const d = Math.abs(a.hue - b.hue); return Math.min(d, 360 - d) > 30; }));
    if (spread) {
      findings.push({ rule: 'hue-gradient', detail: `A gradient that travels between different hues: ${g[0].slice(0, 90)}… Use one flat surface colour, or a gradient within a single hue (light to dark).` });
      break;
    }
  }

  if (/background-clip\s*:\s*text/i.test(text) && /(?:linear|radial)-gradient\([^;{}]*(?:#|rgb|hsl)/i.test(text)) {
    for (const rule of text.matchAll(/\{[^{}]*background-clip\s*:\s*text[^{}]*\}/gi)) {
      const stops = colorsIn(rule[0]).map((c) => hueSat(c.rgb)).filter((c) => c.sat >= 0.3);
      if (stops.length > 0) {
        findings.push({ rule: 'gradient-text', detail: 'Coloured gradient clipped into text. Use a solid text colour.' });
        break;
      }
    }
  }

  const visible = text.replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ');
  const emoji = [...new Set(visible.match(EMOJI) ?? [])];
  if (emoji.length > 0) findings.push({ rule: 'emoji', detail: `Emoji used as icons or decoration: ${emoji.slice(0, 6).join(' ')}. Use one line-icon style in inline SVG, or no icon.` });

  const hype = [...new Set((visible.match(HYPE) ?? []).map((w) => w.toLowerCase()))];
  if (hype.length > 0) findings.push({ rule: 'hype-copy', detail: `Filler marketing words: ${hype.slice(0, 6).join(', ')}. Say the concrete thing the product does.` });

  const stock = [...new Set((visible.match(STOCK) ?? []).map((w) => w.toLowerCase().trim()))];
  if (stock.length > 0) findings.push({ rule: 'stock-phrase', detail: `Lines that would fit any business: "${stock.slice(0, 4).join('", "')}". Say what this product does, for whom, with one checkable fact. Social proof only if it is real and named.` });

  const residue = [...new Set((visible.match(RESIDUE) ?? []).map((w) => w.toLowerCase()))];
  if (residue.length > 0) findings.push({ rule: 'placeholder', detail: `Template leftovers or placeholder data: ${residue.slice(0, 5).join(', ')}. Write the real, specific thing.` });

  const bangs = (visible.match(/[A-Za-z][!]+(?=\s|$)/g) ?? []).length;
  if (bangs > 0) findings.push({ rule: 'exclamation', detail: `${bangs} exclamation mark${bangs === 1 ? '' : 's'} in the copy. State it plainly.` });

  if ((visible.match(/—/g) ?? []).length > 3) findings.push({ rule: 'em-dash', detail: 'Em dashes throughout the copy. Use a comma, a period or parentheses.' });

  if (/animate-(?:pulse|ping|bounce)|@keyframes\s+(?:pulse|ping|float|shimmer|breathe|glow)\b/i.test(text)) {
    findings.push({ rule: 'idle-motion', detail: 'Pulsing, floating, breathing or shimmering idle animation. Remove it; motion only on entrance and on interaction.' });
  }

  if (/transition\s*:\s*all\b|transition-property\s*:\s*all\b|\btransition-all\b/i.test(text)) {
    findings.push({ rule: 'transition-all', detail: '`transition: all`. Transition only the properties that change (colour, background, transform, opacity).' });
  }

  if (/:hover[^{}]*\{[^{}]*(?:scale\(\s*1\.(?:0[4-9]|[1-9])|scale\s*:\s*1\.(?:0[4-9]|[1-9]))/i.test(text)) {
    findings.push({ rule: 'hover-scale', detail: 'Elements that grow on hover (scale 1.04 or more). Answer the pointer with a colour or surface step and at most a 2px lift; a tiny scale down on press.' });
  }

  if (/@keyframes[^{]*\{[^@]*?\b(?:width|height|top|left)\s*:/i.test(text)) {
    findings.push({ rule: 'layout-animation', detail: 'An animation changes width, height, top or left. Animate transform and opacity only.' });
  }

  // Heavy headings, shouted labels
  if (/\bh[1-3]\b[^{}]*\{[^{}]*font-weight\s*:\s*(?:800|900|bolder)/i.test(text) || /font-weight\s*:\s*900/i.test(text)) {
    findings.push({ rule: 'heavy-heading', detail: 'Headings at weight 800-900. Unless the design system sets that, use its heading weight and let size carry the hierarchy.' });
  }
  const shouted = (text.match(/\{[^{}]*text-transform\s*:\s*uppercase[^{}]*letter-spacing\s*:\s*(?:0?\.(?:0[8-9]|[1-9])\d*em|[2-9](?:\.\d+)?px)[^{}]*\}|\{[^{}]*letter-spacing\s*:\s*(?:0?\.(?:0[8-9]|[1-9])\d*em|[2-9](?:\.\d+)?px)[^{}]*text-transform\s*:\s*uppercase[^{}]*\}/gi) ?? []).length;
  if (shouted > 2) findings.push({ rule: 'shouted-labels', detail: `${shouted} styles with wide-tracked uppercase labels. Unless the design system uses them, write labels in sentence case at normal tracking.` });

  // Coloured glow: a saturated colour in a blurred shadow
  for (const sh of text.matchAll(/(?:box-shadow|filter)\s*:\s*([^;{}]+)/gi)) {
    if (!/\b(?:1[2-9]|[2-9]\d|\d{3})px/.test(sh[1])) continue;
    const hot = colorsIn(sh[1]).filter((c) => { const h = hueSat(c.rgb); return h.sat >= 0.5 && h.light > 0.3 && h.light < 0.8 && !isAllowed(c.rgb); });
    if (hot.length > 0) {
      findings.push({ rule: 'colored-glow', detail: `A coloured glow or tinted shadow (${sh[0].slice(0, 70)}…). Depth comes from surface steps, hairline borders and neutral shadows; ambient light only through the design system's own staging.` });
      break;
    }
  }

  if (hasArtBehindHeading(text)) {
    findings.push({ rule: 'art-behind-text', detail: 'A filled .art-field sits in a decorative layer behind a heading, so the text runs over a hard-edged coloured panel. Behind text, draw only bare shapes (inline SVG with no field background), or move the field into a .media frame beside the text.' });
  }

  return findings;
}

/**
 * A section whose aria-hidden decorative layer holds a filled `.art-field` and which also has a
 * heading: the field paints an opaque rectangle under the text. Fields belong in media frames.
 */
function hasArtBehindHeading(html: string): boolean {
  // The decorative layer itself, or its first child, carries the field.
  const filledLayer = /<div\b(?=[^>]*aria-hidden="true")[^>]*>(?:\s*<div\b[^>]*class="[^"]*\bart-field\b)|<div\b(?=[^>]*aria-hidden="true")(?=[^>]*class="[^"]*\bart-field\b)/i;
  for (const section of html.matchAll(/<(section|header)\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
    if (/<h[12]\b/i.test(section[2]) && filledLayer.test(section[2])) return true;
  }
  return false;
}

/**
 * The same tells as prose for a model that is about to build a page: each ban
 * comes with what to do instead, because a ban alone makes a model reach for
 * the next default.
 */
export const ANTI_SLOP_RULES = `A page reads as AI-made when it is built from defaults nobody decided on. The design system you were given wins over this list: if it uses a pill label, a centred hero or an uppercase eyebrow, that is its choice and you keep it. Everything YOU add must avoid the following. A lint checks your output and rejects most of these.

SURFACES AND COLOUR
- No indigo, violet, purple, lavender or magenta (hues 235-340°: #6366f1, #8b5cf6, #7c3aed, #a855f7, #667eea, #764ba2, #ec4899 and neighbours) unless the system defines it. If the product interface needs an accent, pick ONE hue with a reason in the product's world and use it on the one or two things that matter.
- No gradient that travels from one hue to another, anywhere. Surfaces are flat, or shade within one hue.
- No coloured gradient text, coloured glow, tinted drop shadow, neon border or blurred colour blob behind content. Depth comes from surface steps, hairline borders (6-10% opacity) and neutral shadows.
- No glass card with a white inner highlight and a coloured shadow; no bright or pastel panel behind a mockup to make it pop. A mockup sits on the page in the system's own frame.
- Not everything highlighted: three text roles from one neutral ramp, one accent.

TYPE
- Heading weights come from the system; never 800-900 on your own. Size carries hierarchy.
- No wide-tracked uppercase labels of your own, no italic for emphasis, no single word swapped into a serif.
- Numbers in one format with tabular figures; no negative tracking on small text; no headline wrapping past four lines.

ICONS AND COMPONENTS
- No emoji as icons, bullets, status or inside pills, and no sparkle for anything AI. One line-icon style in inline SVG at one size and stroke, in the text colour, or no icon.
- No "New", "Pro", "Beta" or "Introducing X" pill above a headline unless it is real news and the system has that element.
- Not every element a full pill; radius follows the system and nested radii shrink with padding.
- No three equal cards of icon + bold word + one vague sentence. Show fewer things concretely, or vary the spans.
- No card around everything: if removing the border, background and radius changes nothing, it is not a card. At most two boxes deep.
- No glossy orb, gradient tile or sparkle as a logo: the product name as text with a flat mark.

HERO AND PAGE
- At most one primary and one secondary action in the hero; no chips, avatar rows or star ratings stacked under the buttons unless they are real and sourced.
- No floating blobs, orbs, grids or glowing lines behind the hero. A plain ground in the system's lighting, or one real visual.
- Text never runs over a hard-edged coloured panel. Art behind a heading is bare shapes (inline SVG with no field background) that stay clear of the text column; a filled art field goes in a media frame beside the text.
- A hero visual that is an empty box or a generic picture is a failure: show the product.
- Not a visual in every section, and not the same layout for every section. No section left half empty.

PRODUCT VISUALS
- Show ONE moment of the product that proves the headline (a scheduling tool: one week with a booked slot; an invoicing tool: one invoice being paid), not the whole app.
- No dashboard of equal stat cards with a sparkline or mini bar chart in each; no rainbow, glowing or pill-shaped chart bars. One main view, one highlight colour, muted grid.
- Everything inside one visual tells the same story: the same client, number and amount wherever they appear. Plausible, consistent data, never $123,456.
- Interface follows the page's mode (dark page: dark interface), neutrals plus the one accent. No text, fake buttons or fake logos baked into pictures. No hard-edged image on a different black from the page.
- No glossy 3D blobs, liquid chrome, nebulas, floating cubes, neon circuits, holograms, glowing brains, robots, rockets or crystals.

COPY
- The headline says what the product does, for whom, and must fail the swap test: it should not fit another product if you change the name.
- Banned words, because each stands in for a fact: supercharge, turbocharge, seamless, unlock, unleash, revolutionary, transformative, game-changing, AI-powered, empower, harness, leverage, elevate, effortless, next-generation, cutting-edge, state-of-the-art, world-class, best-in-class, holistic, synergy, reimagine, robust, unparalleled, delve, tapestry, myriad. Write the fact instead (the setup steps, the failure case, the figure).
- Banned lines: "In today's fast-paced world", "Unlock the power of", "The future of X is here", "Say goodbye to", "Whether you're A or B", "Join thousands of", "Trusted by teams worldwide", "X made simple", "at your fingertips", "in just a few clicks", "It's not just X, it's Y", greetings like "Welcome back".
- No exclamation marks, no em dashes as a tic, no "not X but Y" contrast frames, no "No forms, no fuss" negation runs, no virtue words about yourself (honest, calm, simply, genuinely).
- No invented reviews, customers, awards or precise-sounding figures used as decoration; no strip of three or four big numbers over one-word labels unless each is a plain fact of this product. A change needs its baseline ("+12% vs last month").
- No placeholders: lorem ipsum, [Company], Jane Doe, Acme, "coming soon". Buttons are a verb and an object. Labels and buttons have no trailing period.

MOTION
- No pulsing, pinging, breathing, floating or shimmering idle animation; no parallax; nothing that moves because the page scrolled.
- No \`transition: all\`, no cards that grow on hover, no bouncy springs. Hover is a colour or surface step and at most a 2px lift; press is a tiny scale down. One ease-out curve, one short entrance.
- Animate transform and opacity only.`;
