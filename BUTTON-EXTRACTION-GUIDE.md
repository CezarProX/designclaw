# Component Extraction Guide — What Goes Wrong and How to Fix It

> Reference case: navarro.ro — Button, Hero Heading, and Card extraction

---

## 1. The Actual Button (What We Need to Reproduce)

### HTML Structure (navarro.ro `index.html` line 220)
```html
<a class="_root_1wdaq_244 _variant_1wdaq_266 _home-primary_1wdaq_291 cursor-newtab"
   href="mailto:business@navarro.ro">
  <span class="_tp_1p2oi_244">Get In Touch</span>
  <svg fill="none" height="10" width="11"
       style="color: rgb(0, 0, 0); transform: rotate(-45deg) scale(1.1);">
    <path d="M0.55 5H10.45M10.45 5L6.74 1.29M10.45 5L6.74 8.71"
          stroke="currentColor" stroke-width="1.12"
          stroke-linecap="round" stroke-linejoin="round"/>
  </svg>
</a>
```

**Key insight**: 3 CSS classes compose the button's look through layered specificity:
- `_root_1wdaq_244` — base flex container
- `_variant_1wdaq_266` — pill shape (border-radius: 100px, padding: 15px 32px)
- `_home-primary_1wdaq_291` — metallic gradient + glow

### The Exact CSS (from `css/index-BTuwZf3R.css`)

```css
/* Layer 1: Base button */
._root_1wdaq_244 {
  position: relative;
  display: flex;
  flex-flow: row nowrap;
  gap: 8px;
  place-items: center;
  flex-shrink: 0;
  flex-grow: 0;
  font-size: 0.9375rem;      /* 15px */
  font-weight: 400;
  transition: 0.3s ease-in-out;
}

/* Layer 2: Pill variant */
._root_1wdaq_244._variant_1wdaq_266 {
  display: flex;
  flex-flow: row nowrap;
  gap: 5px;
  place-items: center;
  border-radius: 100px;       /* full pill */
  padding: 15px 32px;
  transition: 0.3s ease-in-out;
}
._root_1wdaq_244._variant_1wdaq_266 span {
  font-size: 0.9375rem;
  font-weight: 500;
}
._root_1wdaq_244._variant_1wdaq_266 svg {
  transform: scale(1.15);
}

/* Layer 3: Metallic gradient (THE MONEY SHOT) */
._root_1wdaq_244._variant_1wdaq_266._home-primary_1wdaq_291 {
  background: linear-gradient(180deg, #cdcdcd, #7a7a7a 48%, #6d6d6d);
  box-shadow: inset 0 -0.3px 0 1px #cdcdcd, -1px 3px 20px rgba(255,255,255,0.3);
}

/* Hover: lime-green glow replaces the white inset */
._root_1wdaq_244._variant_1wdaq_266._home-primary_1wdaq_291:hover {
  box-shadow: inset 0 -0.3px 0 1px #c6ff69, 0 0 8px #c6ff69;
}

/* Text is dark on the light metallic surface */
._root_1wdaq_244._variant_1wdaq_266._home-primary_1wdaq_291 span {
  color: #070707;
}

/* Press-down micro-interaction */
._root_1wdaq_244._variant_1wdaq_266:active {
  transform: scale(0.98);
}
```

### Font
- `font-family: Geist` — loaded via @font-face (woff2), weights 300/400/500/700

### What Makes This Button Special
1. **Metallic gradient** — top-to-bottom silver (#cdcdcd → #7a7a7a → #6d6d6d)
2. **Double box-shadow** — inset border simulation + outer white glow
3. **Hover swaps the glow** — white → lime green (#c6ff69)
4. **Pill shape** — border-radius: 100px
5. **Arrow icon** — SVG rotated -45deg (diagonal arrow)
6. **Dark text on light gradient** — color: #070707

---

## 2. Where the CSS Lives (Pattern for Any Website)

On navarro.ro, the button CSS is NOT in:
- Inline `<style>` tags (empty or minimal)
- The element's `style=""` attribute (only `margin-left: 20px`)

It IS in:
- **External CSS file**: `css/index-BTuwZf3R.css` (linked at line 36 of index.html)
- The file is **minified into a single line** (~500KB)
- Class names are **CSS Module hashes** (e.g., `_root_1wdaq_244`)

### How to Find Button CSS on ANY Website

**Strategy 1: `getComputedStyle()` — gives you resolved values**
```js
const el = document.querySelector('a[class*="home-primary"]');
const st = getComputedStyle(el);
// st.backgroundImage → "linear-gradient(180deg, rgb(205, 205, 205), rgb(122, 122, 122) 48%, rgb(109, 109, 109))"
// st.boxShadow → "rgb(205, 205, 205) 0px -0.3px 0px 1px inset, rgba(255, 255, 255, 0.3) -1px 3px 20px 0px"
// st.borderRadius → "100px"
// st.padding → "15px 32px"
```

**Strategy 2: `document.styleSheets` API — gives you authored CSS including :hover**
```js
for (const sheet of document.styleSheets) {
  try {
    for (const rule of sheet.cssRules) {
      // Find rules that match our element
      if (rule.selectorText?.includes('home-primary')) {
        console.log(rule.cssText);
      }
      // Find hover rules
      if (rule.selectorText?.includes(':hover') && rule.selectorText.includes('home-primary')) {
        console.log('HOVER:', rule.cssText);
      }
    }
  } catch {} // cross-origin sheets throw
}
```

**Strategy 3: Cross-origin fetch — for CDN-hosted CSS**
```js
// If sheet.cssRules throws (CORS), fetch the CSS file server-side
const link = document.querySelector('link[rel="stylesheet"]');
const response = await fetch(link.href); // do this on the server, not in browser
const css = await response.text();
```

---

## 3. What the Current Extractor Does Wrong

### Problem A: Nav/Header buttons are invisible to the heuristic pass

`computedExtractor.ts` line 160:
```js
if ((el as HTMLElement).closest('nav, header')) continue; // skip nav links
```

The "Get In Touch" button at line 220 is inside `<nav>` → **skipped**.

**Why it exists**: To avoid detecting nav links ("Home", "About", "Services") as buttons.

**The fix**: Don't skip ALL elements in nav/header. Skip only elements that LOOK like nav links:
```js
// Instead of blanket skip:
if ((el as HTMLElement).closest('nav, header')) continue;

// Do smart filtering:
if ((el as HTMLElement).closest('nav, header')) {
  const st = getComputedStyle(el);
  const hasPadding = parseFloat(st.paddingTop) > 8 && parseFloat(st.paddingLeft) > 16;
  const hasBgOrGradient = h.notTransparent(st.backgroundColor) ||
    (st.backgroundImage !== 'none' && st.backgroundImage.includes('gradient'));
  const hasRadius = parseFloat(st.borderRadius) > 4;
  // If it has padding + visual treatment → it's a CTA button, not a nav link
  if (!(hasPadding && (hasBgOrGradient || hasRadius))) continue;
}
```

### Problem B: First-pass selectors miss CSS-module hashed class names

`computedExtractor.ts` line 151-153:
```js
const btnElements = document.querySelectorAll(
  'button, a[class*="btn" i], a[class*="button" i], [role="button"], ' +
  'a[class*="cta" i], a[class*="CTA"], [class*="btn" i]'
);
```

Navarro's classes are `_root_1wdaq_244 _variant_1wdaq_266 _home-primary_1wdaq_291`.
None contain "btn", "button", or "cta". The first pass **misses this button entirely**.

**The fix**: Add a visual heuristic pass specifically for `<a>` tags with button-like computed styles, even in nav/header:
```js
// Third pass: find <a> tags with button-like styling (gradient bg, pill radius, padding)
const allLinks = document.querySelectorAll('a[href]');
for (const el of allLinks) {
  const st = getComputedStyle(el);
  const hasGradient = st.backgroundImage !== 'none' && st.backgroundImage.includes('gradient');
  const hasSolidBg = h.notTransparent(st.backgroundColor);
  const hasPillRadius = parseFloat(st.borderRadius) >= 20;
  const hasPadding = parseFloat(st.paddingTop) >= 10;

  if ((hasGradient || (hasSolidBg && hasPillRadius)) && hasPadding) {
    const alreadyFound = allBtnCandidates.some(b => b === el);
    if (!alreadyFound) allBtnCandidates.push(el);
  }
}
```

### Problem C: Floating CTA bar gets classified as a regular button

navarro.ro has a floating CTA bar at the bottom of the page:
```html
<button class="_root_1wdaq_244 _floating-root_zt9h2_244" style="position: fixed; bottom: 4%;">
  <div class="_content_zt9h2_274">
    <p>Find out the issues with your website.</p>
    <span>And receive a detailed analysis.</span>
  </div>
</button>
```

This is a `<button>` element → matches the first-pass selector → gets extracted as a regular button → its long text content ("Find out the issues...") shows in the preview.

**The fix**: Detect and exclude fixed/floating multi-element bars:
```js
for (const el of allBtnCandidates) {
  const st = getComputedStyle(el);

  // Skip floating bars (position: fixed with large width)
  if (st.position === 'fixed' && parseFloat(st.width) > 300) continue;

  // Skip elements with too much text (bars, not buttons)
  const text = el.textContent?.trim() || '';
  if (text.length > 80) continue; // real buttons rarely have 80+ chars

  // ... rest of extraction
}
```

### Problem D: `backgroundImage` might not resolve for shorthand `background:`

When CSS uses `background: linear-gradient(...)` shorthand, `getComputedStyle` should return the gradient in `backgroundImage`. But in some Puppeteer/Chrome versions, the shorthand may resolve differently.

**The fix**: Also check `background` shorthand:
```js
const bgImage = st.backgroundImage;
const bgShorthand = st.background; // fallback
const gradient = (bgImage !== 'none' && bgImage.includes('gradient'))
  ? bgImage
  : (bgShorthand.includes('gradient') ? bgShorthand : '');
```

### Problem E: Hover state matching with compound selectors

The hover rule selector is:
```
._root_1wdaq_244._variant_1wdaq_266._home-primary_1wdaq_291:hover
```

After stripping `:hover`, it becomes:
```
._root_1wdaq_244._variant_1wdaq_266._home-primary_1wdaq_291
```

`el.matches()` should work with this compound selector. BUT if the stylesheet has additional combinators or pseudo-elements, `el.matches()` might throw. The current code has a `try/catch` around it (line 210-217) but it silently drops the hover data.

**The fix**: Log when matches() fails so you can debug:
```js
try {
  if (el.matches(baseSelector)) {
    // extract hover styles
  }
} catch (e) {
  // Log the failing selector for debugging
  console.warn(`[DesignClaw] el.matches failed for: ${baseSelector}`);
}
```

---

## 4. Primary Button Selection (ComponentPreview.tsx)

Current logic at line 149:
```js
const primaryBtn = buttons.find((b) => b.variant === 'gradient') ??
  buttons.find((b) => isVisible(b.background)) ??
  buttons[0];
```

This is fragile. A better heuristic:

```js
const primaryBtn = selectPrimaryButton(buttons);

function selectPrimaryButton(buttons) {
  // Score each button
  const scored = buttons.map(btn => {
    let score = 0;

    // Prefer gradient/metallic buttons
    if (btn.variant === 'gradient') score += 10;

    // Prefer CTA-like text
    const ctaWords = ['contact', 'get in touch', 'get started', 'sign up', 'buy', 'book', 'schedule', 'try', 'start'];
    if (ctaWords.some(w => btn.textContent.toLowerCase().includes(w))) score += 8;

    // Prefer buttons with visible background
    if (isVisible(btn.background) || btn.backgroundImage) score += 3;

    // Prefer buttons with pill radius (>= 50px)
    if (parseFloat(btn.borderRadius) >= 50) score += 2;

    // Prefer buttons with icon
    if (btn.hasIcon) score += 1;

    // Penalize very long text (floating bars, not real buttons)
    if (btn.textContent.length > 60) score -= 15;

    // Penalize buttons with transparent background and no gradient
    if (!isVisible(btn.background) && !btn.backgroundImage) score -= 5;

    return { btn, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.btn ?? buttons[0];
}
```

---

## 5. Generic Extraction Strategy for Any Website

### Where buttons hide (by CSS architecture type)

| CSS Architecture | Class Pattern | Where CSS Lives | Example |
|---|---|---|---|
| **CSS Modules** (React/Vue) | `_root_1wdaq_244`, `_btn_abc123` | External .css file, minified | navarro.ro |
| **Tailwind CSS** | `px-4 py-2 bg-blue-500 rounded-full` | Inline classes → utility CSS file | Most modern SaaS |
| **BEM** | `.button--primary`, `.cta__btn` | External stylesheet, readable | Enterprise sites |
| **CSS-in-JS** (styled-components) | `.sc-dkPtRN`, `css-1a2b3c` | `<style>` tags injected at runtime | Gatsby/Next.js sites |
| **Vanilla CSS** | `.btn`, `.primary-btn` | External stylesheet or `<style>` tag | WordPress, simple sites |

### Universal extraction algorithm

```
1. FIND the button element:
   a. querySelectorAll('button, a[href], [role="button"]')
   b. Filter by computed style: has (padding >= 8px) AND (background OR border OR gradient OR border-radius >= 8px)
   c. Filter by display: flex, inline-flex, inline-block
   d. Filter by text length: < 80 chars (not a bar or paragraph)

2. GET the full visual data via getComputedStyle:
   - backgroundImage (CRITICAL — this catches gradients)
   - backgroundColor (fallback for solid buttons)
   - boxShadow (inset shadows simulate borders; outer shadows add depth)
   - borderRadius
   - padding
   - fontSize, fontWeight, fontFamily, letterSpacing
   - color (text color)
   - border
   - transition
   - display, gap

3. GET hover/active states from document.styleSheets:
   - Walk every rule in every accessible stylesheet
   - Match :hover/:active/:focus rules where el.matches(baseSelector)
   - Extract: boxShadow, backgroundColor, color, transform, borderColor, backgroundImage

4. GET inner structure:
   - Check for <svg> child (icon)
   - Check icon position (before or after text)
   - Get the SVG outerHTML for exact reproduction
   - Get <span> computed styles (may differ from <a> computed styles)

5. CLASSIFY the button variant:
   - "gradient" — backgroundImage contains 'gradient'
   - "metallic" — gradient from light to dark gray + inset box-shadow
   - "solid" — opaque backgroundColor, no gradient
   - "outlined" — transparent bg + visible border
   - "ghost" — transparent bg, no border, text-only
   - "glass" — semi-transparent bg + backdrop-filter: blur()

6. RANK for primary button selection:
   - CTA text content (+8): "get in touch", "contact", "get started", "sign up"
   - Has gradient (+10)
   - Has visible background (+3)
   - Has pill radius >= 50px (+2)
   - Has icon (+1)
   - Long text > 60 chars (-15, it's a bar not a button)
   - position: fixed (-10, it's a floating element)
```

---

## 6. Navarro-Specific Extraction Checklist

To correctly extract and reproduce the navarro "Get In Touch" button:

- [ ] **backgroundImage**: `linear-gradient(180deg, #cdcdcd, #7a7a7a 48%, #6d6d6d)` — NOT backgroundColor
- [ ] **boxShadow (default)**: `inset 0 -0.3px 0 1px #cdcdcd, -1px 3px 20px rgba(255,255,255,0.3)` — double shadow: inset border + outer glow
- [ ] **boxShadow (hover)**: `inset 0 -0.3px 0 1px #c6ff69, 0 0 8px #c6ff69` — lime green glow
- [ ] **borderRadius**: `100px` (full pill)
- [ ] **padding**: `15px 32px`
- [ ] **fontSize**: `0.9375rem` (15px)
- [ ] **fontWeight**: `500` (medium, on the inner span)
- [ ] **fontFamily**: `Geist`
- [ ] **color**: `#070707` (near-black text)
- [ ] **transition**: `0.3s ease-in-out`
- [ ] **transform (active)**: `scale(0.98)` — press-down micro-interaction
- [ ] **Icon**: SVG arrow, `rotate(-45deg) scale(1.1)`, `stroke: currentColor`, positioned after text
- [ ] **textContent**: "Get In Touch" (not "Find out the issues with your website")
- [ ] **variant**: `gradient` or `metallic`

---
---

# PART 2: Hero Heading Extraction

> Reference: navarro.ro h1 "Superior design compared to the EU market."

---

## 7. The Actual Heading (What We Need to Reproduce)

### HTML Structure (navarro.ro `index.html` line 394)
```html
<div class="_glass_container_rygxp_600">
  <div class="_container_rygxp_264">
    <h1 class="_tp_1p2oi_244 _fade-in-section_y2jc9_1">
      Superior design
      <br/>
      compared to the
      <b>EU</b>
      market.
    </h1>
    <p class="_tp_1p2oi_244 _fade-in-section_y2jc9_1">
      I create premium designs for those who
      <br/>
      understand the value of details.
    </p>
  </div>
</div>
```

### The Exact CSS (from `css/index-BTuwZf3R.css`)

```css
/* Base typography reset (applies to ALL text on navarro) */
._tp_1p2oi_244 {
  margin: 0;
  padding: 0;
  font-weight: 300;
  display: block;
  text-align: start;
}

/* The h1 inside the glass hero section */
._root_rygxp_244 ._glass_container_rygxp_600 ._container_rygxp_264 h1 {
  text-align: center;
  font-size: 5rem;            /* 80px */
  color: #fff;
  font-weight: 700;
  line-height: 101%;          /* VERY tight — barely more than font-size */
  letter-spacing: -0.3rem;    /* -4.8px — aggressive negative tracking */
}

/* The accent word "EU" is lime green */
._root_rygxp_244 ._glass_container_rygxp_600 ._container_rygxp_264 h1 b {
  color: #c6ff69;
}

/* The subtitle below the h1 */
._root_rygxp_244 ._glass_container_rygxp_600 ._container_rygxp_264 p {
  margin-top: 40px;
  max-width: 700px;
  text-align: center;
  font-size: 2.0625rem;       /* 33px */
  color: #fff;
  font-weight: 500;
  line-height: 2.25rem;       /* 36px */
  letter-spacing: -0.11875rem; /* -1.9px */
}
```

### What Makes This Heading Special
1. **5rem (80px) font** — massive display heading
2. **line-height: 101%** — extremely tight, nearly 1:1 with font-size
3. **letter-spacing: -0.3rem** — aggressive negative tracking for that premium compressed look
4. **Bold "EU" in lime green** (#c6ff69) — accent color within heading
5. **Glass container** — sits on a frosted glass backdrop with blur and gradient overlays
6. **Font: Geist, weight 700**

---

## 8. What the Current Extractor Does Wrong (Heading)

### Problem F: `letterSpacing` is absolute but fontSize gets clamped

The type scale extractor (`computedExtractor.ts` lines 67-91) correctly captures:
```js
fontSize: "80px"          // getComputedStyle resolves 5rem → 80px
letterSpacing: "-4.8px"   // getComputedStyle resolves -0.3rem → -4.8px
lineHeight: "80.8px"      // getComputedStyle resolves 101% × 80px = 80.8px
```

But `ComponentPreview.tsx` line 205 **clamps fontSize to 36px**:
```jsx
fontSize: `${Math.min(parseFloat(heroEntry.fontSize), 36)}px`,
```

The letterSpacing and lineHeight are NOT scaled. So you get:

| Property | Original (at 80px) | Preview (at 36px) | Ratio |
|---|---|---|---|
| fontSize | 80px | 36px | 0.45x |
| letterSpacing | -4.8px | -4.8px (unchanged!) | effectively 2.2x too aggressive |
| lineHeight | 80.8px | 80.8px (unchanged!) | effectively 2.2x too generous |

At 80px, `-4.8px` tracking = -6% of font size → premium tight look.
At 36px, `-4.8px` tracking = -13.3% of font size → **letters overlap and crash into each other**.

At 80px, `80.8px` lineHeight = 101% of font → tight.
At 36px, `80.8px` lineHeight = 224% of font → **massive gap between lines** (or it looks fine because the text wraps less).

**The fix — scale proportionally when clamping:**
```jsx
const maxPreviewFontSize = 36;
const originalFontSize = parseFloat(heroEntry.fontSize);
const scaleFactor = Math.min(originalFontSize, maxPreviewFontSize) / originalFontSize;
const clampedFontSize = originalFontSize * scaleFactor;

// Scale letterSpacing and lineHeight by the same factor
const scaledLetterSpacing = heroEntry.letterSpacing !== 'normal'
  ? `${parseFloat(heroEntry.letterSpacing) * scaleFactor}px`
  : undefined;
const scaledLineHeight = heroEntry.lineHeight
  ? `${parseFloat(heroEntry.lineHeight) * scaleFactor}px`
  : undefined;

<p style={{
  fontSize: `${clampedFontSize}px`,
  fontWeight: heroEntry.fontWeight,
  lineHeight: scaledLineHeight,        // was: heroEntry.lineHeight (unscaled)
  letterSpacing: scaledLetterSpacing,   // was: heroEntry.letterSpacing (unscaled)
  fontFamily: heroEntry.fontFamily,
}}>
```

With this fix for navarro:
- fontSize: 36px (clamped from 80px)
- letterSpacing: -4.8px × 0.45 = **-2.16px** (proportionally correct)
- lineHeight: 80.8px × 0.45 = **36.36px** (proportionally correct — still tight at ~101%)

### Problem G: lineHeight and letterSpacing are stored as absolute pixels, not relative

`getComputedStyle` always resolves to absolute values:
- `line-height: 101%` → `"80.8px"`
- `letter-spacing: -0.3rem` → `"-4.8px"`

But the AUTHORED values (101%, -0.3rem) carry proportional intent. The extractor loses this.

**The fix — extract BOTH computed and authored values:**
```js
// In computedExtractor, also walk document.styleSheets to find authored values
function getAuthoredStyles(el: Element): Record<string, string> {
  const authored: Record<string, string> = {};
  const classes = [...(el as HTMLElement).classList];
  
  for (const sheet of document.styleSheets) {
    try {
      for (const rule of sheet.cssRules) {
        if (rule instanceof CSSStyleRule) {
          try {
            if (el.matches(rule.selectorText)) {
              // Capture the authored (non-computed) values
              if (rule.style.lineHeight) authored.lineHeight = rule.style.lineHeight;
              if (rule.style.letterSpacing) authored.letterSpacing = rule.style.letterSpacing;
              if (rule.style.fontSize) authored.fontSize = rule.style.fontSize;
            }
          } catch {}
        }
      }
    } catch {}
  }
  return authored;
}
```

Then the type scale entry could include:
```json
{
  "element": "h1",
  "fontSize": "80px",
  "fontSizeAuthored": "5rem",
  "lineHeight": "80.8px",
  "lineHeightAuthored": "101%",
  "letterSpacing": "-4.8px",
  "letterSpacingAuthored": "-0.3rem"
}
```

ComponentPreview can then use authored values (which scale naturally with font-size changes) or computed values with manual scaling.

### Problem H: Type scale deduplication loses headings with same size

`computedExtractor.ts` line 77:
```js
const key = `${style.fontSize}-${style.fontWeight}`;
if (!seenSizes.has(key) && seenSizes.size < 30) {
```

If two different headings have the same fontSize-fontWeight combo (e.g., two h2s at 16px/500), only the first one is kept. The navarro h1 is unique (80px/700) so this doesn't bite here, but it can lose important headings on other sites.

### Problem I: `sampleText` includes inline element text and whitespace

`el.textContent?.trim().slice(0, 50)` on the navarro h1 gives:
```
"Superior design\n         compared to the\n    "
```

The `trim()` helps, but the text includes `<br/>` whitespace and the `<b>EU</b>` text all concatenated. The preview should show clean text.

**The fix:**
```js
// Normalize whitespace in sample text
sampleText: (el.textContent?.replace(/\s+/g, ' ').trim() || '').slice(0, 50),
```

### Problem J: No accent color information from inner elements

The navarro h1 has `<b>EU</b>` with `color: #c6ff69`. The type scale extractor only captures the h1's own color (#fff), not the accent color inside it.

**The fix — capture inner accent colors:**
```js
// After pushing to typeScale, also check for accent-colored children
const accentChildren = el.querySelectorAll('b, strong, em, mark, span[style*="color"]');
const accentColors: string[] = [];
for (const child of accentChildren) {
  const childColor = getComputedStyle(child).color;
  if (childColor !== style.color && h.notTransparent(childColor)) {
    accentColors.push(childColor);
  }
}
// Add to the type scale entry
typeScale[typeScale.length - 1].accentColors = accentColors;
```

---

## 9. Hero Heading Extraction Strategy (Any Website)

```
1. FIND the hero heading:
   a. Look for h1 first — most sites have one h1
   b. If no h1, look for the LARGEST h2 in the first section/hero
   c. If no headings, look for the largest text element in the first viewport

2. GET typography data via getComputedStyle:
   - fontSize (absolute px)
   - fontWeight
   - lineHeight (absolute px — remember to convert back to relative for preview)
   - letterSpacing (absolute px — same)
   - color
   - fontFamily
   - textTransform (uppercase, lowercase, capitalize)
   - textAlign

3. GET authored (relative) values from document.styleSheets:
   - fontSize (em, rem, vw, clamp() — these show responsive intent)
   - lineHeight (%, unitless — shows proportional intent)
   - letterSpacing (em, rem — scales with font-size)

4. GET inner accent colors:
   - Walk <b>, <strong>, <em>, <mark>, <span> children
   - Capture any colors different from the parent heading

5. GET the container context:
   - maxWidth of the heading's parent container
   - textAlign
   - Any glass/blur/backdrop effects on the container

6. NORMALIZE sample text:
   - Replace /\s+/g with single space
   - Trim
   - Note <br/> positions (they indicate intentional line breaks)
```

---

## 10. Navarro-Specific Heading Checklist

- [ ] **fontSize**: `5rem` / `80px` — authored as rem so it scales
- [ ] **fontWeight**: `700`
- [ ] **lineHeight**: `101%` / `80.8px` — CRITICAL: nearly 1:1, gives the dense premium look
- [ ] **letterSpacing**: `-0.3rem` / `-4.8px` — CRITICAL: aggressive negative tracking
- [ ] **color**: `#fff` (white)
- [ ] **accentColor**: `#c6ff69` (lime green on `<b>EU</b>`)
- [ ] **fontFamily**: `Geist`
- [ ] **textAlign**: `center`
- [ ] **container**: max-width 1040px, centered, glass backdrop behind
- [ ] **sampleText**: "Superior design compared to the EU market." (not raw with \n)
- [ ] **Preview scaling**: letterSpacing and lineHeight MUST scale proportionally when fontSize is clamped

---
---

# PART 3: Card Extraction

> Reference: navarro.ro project cards with gradient border wrapper

---

## 11. The Actual Card (What We Need to Reproduce)

### HTML Structure (navarro.ro `index.html` line 429-461)
```html
<!-- LAYER 1: Glowing border wrapper (provides gradient border + hover glow) -->
<div class="_glowing-iconboxes_194ut_8"
     style="--ib-card-color: linear-gradient(110deg, #1e1e1e 0%, rgba(11,11,11,1) 100%);
            --ib-card-border-radius: 34px;
            --ib-card-border-width: 1px;
            --ib-card-border-clr: linear-gradient(140deg, rgb(255 255 255 / 15%) 0%, rgb(31 31 31 / 80%) 24%, rgb(255 255 255 / 13%) 80%, rgb(31 31 31 / 0%) 100%);">

  <!-- LAYER 2: The glow box (carries the gradient border as its background) -->
  <div class="_glowing-iconbox_194ut_8">

    <!-- LAYER 3: The actual card content (dark background fills the inside) -->
    <div class="_card_1tp55_263">
      <img alt="" loading="lazy" src="images/nibiru-DALv0P08.webp"/>

      <!-- LAYER 4: Content overlay with header + footer -->
      <a class="_root_1wdaq_244 cursor-newtab _inset_1tp55_277" href="...">
        <div class="_header_1tp55_291">
          <img alt="" src="images/nibiru-with-logo.svg"/>
          <div>
            <h2><!-- project title --></h2>
            <h2 style="color: rgb(255, 173, 206);">UI/UX Design + Presentations</h2>
          </div>
        </div>
        <div class="_footer_1tp55_324">
          <h3>The biggest entertainment<br/>district in Europe.</h3>
          <button>nibiru.net <svg>→</svg></button>
        </div>
      </a>
    </div>
  </div>
</div>
```

### The Exact CSS

```css
/* ── CSS Variables (set via inline style on the wrapper) ── */
:root {
  --ib-card-color: #0a0a0a;                    /* default, overridden inline */
  --ib-card-border-clr: rgb(255 255 255 / 5%); /* default, overridden inline */
  --ib-card-border-width: 1px;
  --ib-card-border-radius: 30px;               /* default, overridden inline to 34px */
}

/* LAYER 1: Outer wrapper — just sizing */
._glowing-iconboxes_194ut_8 {
  width: 100%;
  height: 100%;
}

/* LAYER 2: The gradient border trick */
._glowing-iconboxes_194ut_8 ._glowing-iconbox_194ut_8 {
  overflow: hidden;
  height: 100%;
  background: var(--ib-card-border-clr);        /* THE GRADIENT BORDER = this background */
  border-radius: var(--ib-card-border-radius);  /* 34px */
  position: relative;
  padding: var(--ib-card-border-width);          /* 1px — this is the "border width" */
}

/* LAYER 2: Hover glow pseudo-elements (both ::before and ::after) */
._glowing-iconboxes_194ut_8 ._glowing-iconbox_194ut_8::before,
._glowing-iconboxes_194ut_8 ._glowing-iconbox_194ut_8::after {
  border-radius: inherit;
  content: "";
  height: 100%;
  left: 0;
  opacity: 0;                                   /* hidden until hover */
  position: absolute;
  top: 0;
  transition: opacity 0.5s;
  width: 100%;
}

/* LAYER 3: Inner card fill (covers the gradient, leaving 1px border visible) */
._glowing-iconboxes_194ut_8 ._glowing-iconbox_194ut_8 > div {
  width: 100%;
  height: 100%;
  background: var(--ib-card-color);              /* linear-gradient(110deg, #1e1e1e, #0b0b0b) */
  border-radius: inherit;
  position: relative;
  z-index: 2;
}

/* Card dimensions */
._card_1tp55_263 {
  height: 710px;
  position: relative;
}

/* Card background image */
._card_1tp55_263 > img {
  position: absolute;
  width: 100%;
  height: 100%;
  transform: scale(1.01);
  z-index: -1;
  object-fit: fill;
}

/* Content overlay */
._inset_1tp55_277 {
  display: flex;
  flex-flow: column nowrap;
  justify-content: space-between;
  align-items: flex-start;
  width: 100%;
  height: 100%;
  padding: 30px 20px 24px;
}

/* Slide wrapper (Swiper) */
._slide_1tp55_256 {
  max-width: 408px;
  display: flex;
  border: 1px solid rgba(73, 73, 73, 0.6);
  border-radius: 36px;
  will-change: transform;
}
```

### What Makes These Cards Special
1. **Gradient border trick** — NOT a CSS `border`. The wrapper has a gradient background + 1px padding. The inner card fills the rest with dark color, leaving the gradient visible as a 1px "border"
2. **CSS variables** — all card properties are driven by `--ib-card-*` custom properties set as inline styles
3. **4-layer nesting** — wrapper → glow box → card → content overlay
4. **Full-bleed background image** — absolute positioned, covers the entire card
5. **710px fixed height** — not responsive to content
6. **Hover glow** — pseudo-elements with `opacity: 0 → 1` transition
7. **Per-card accent colors** — each project has a unique accent (pink for Nibiru, lime for Beach Please)

---

## 12. What the Current Extractor Does Wrong (Card)

### Problem K: Card detection finds the INNER card, not the wrapper that defines the visual style

`computedExtractor.ts` line 111-113:
```js
const cardCandidates = document.querySelectorAll(
  '[class*="card" i], [class*="Card"], [class*="panel" i], [class*="tile" i], ' +
  'article, [class*="feature" i], [class*="pricing" i], [class*="testimonial" i]'
);
```

This finds `_card_1tp55_263` (contains "card"). But `getComputedStyle` on this element returns:
- `backgroundColor`: `rgba(0, 0, 0, 0)` (transparent — the gradient bg is on the PARENT wrapper)
- `borderRadius`: `0px` (the radius is on the wrapper, not the card)
- `boxShadow`: `none`
- `padding`: `0px` (padding is on `_inset_1tp55_277`, 2 levels deep)
- `border`: `none` (the "border" is a gradient background trick on the wrapper)

**Result**: The card preview gets an invisible/empty card because all the visual properties are on the wrapper that the selector doesn't even find.

**The fix — walk UP to the visual wrapper:**
```js
for (const el of Array.from(cardCandidates).slice(0, 20)) {
  let visualEl = el;
  const st = getComputedStyle(el);

  // If this card has no visible background, walk up to find the visual wrapper
  if (!h.notTransparent(st.backgroundColor) && st.backgroundImage === 'none') {
    let parent = el.parentElement;
    for (let i = 0; i < 3 && parent; i++) {
      const parentSt = getComputedStyle(parent);
      if (h.notTransparent(parentSt.backgroundColor) || parentSt.backgroundImage !== 'none') {
        visualEl = parent;
        break;
      }
      parent = parent.parentElement;
    }
  }

  const visualSt = getComputedStyle(visualEl);
  // ... extract from visualSt instead of st
}
```

### Problem L: CSS variable-driven styles are invisible to getComputedStyle on the wrong element

The card's background is `var(--ib-card-color)` which is set as an inline style on the OUTERMOST wrapper:
```html
<div style="--ib-card-color: linear-gradient(110deg, #1e1e1e, rgba(11,11,11,1));">
```

`getComputedStyle` resolves CSS variables, BUT only on the element that uses them. If you run `getComputedStyle` on `_card_1tp55_263`, you won't see the gradient because it's applied to `_glowing-iconbox_194ut_8 > div`.

**The fix — also extract inline CSS custom properties:**
```js
// Check for CSS custom properties on ancestor elements
function getCardVariables(el: Element): Record<string, string> {
  const vars: Record<string, string> = {};
  let current = el.parentElement;
  for (let i = 0; i < 5 && current; i++) {
    const inlineStyle = current.getAttribute('style') || '';
    const varMatches = inlineStyle.matchAll(/--([\w-]+)\s*:\s*([^;]+)/g);
    for (const match of varMatches) {
      if (!vars[`--${match[1]}`]) {
        vars[`--${match[1]}`] = match[2].trim();
      }
    }
    current = current.parentElement;
  }
  return vars;
}
```

### Problem M: Gradient border pattern is completely undetected

The navarro card "border" is not a CSS border at all. It's:
```
wrapper background: gradient  →  1px padding  →  inner div fills the rest with solid dark
```

The extractor looks at `st.border` which is `none`. The gradient border is invisible.

**The fix — detect the gradient-border-wrapper pattern:**
```js
// Detect gradient border trick: parent with gradient bg + small padding + child fills
function detectGradientBorder(el: Element): {
  detected: boolean;
  borderGradient: string;
  borderWidth: string;
  borderRadius: string;
} | null {
  const parent = el.parentElement;
  if (!parent) return null;

  const parentSt = getComputedStyle(parent);
  const hasGradientBg = parentSt.backgroundImage !== 'none' && parentSt.backgroundImage.includes('gradient');
  const hasSmallPadding = parseFloat(parentSt.paddingTop) <= 3;
  const hasRadius = parentSt.borderRadius !== '0px';

  if (hasGradientBg && hasSmallPadding && hasRadius) {
    return {
      detected: true,
      borderGradient: parentSt.backgroundImage,
      borderWidth: parentSt.padding,
      borderRadius: parentSt.borderRadius,
    };
  }
  return null;
}
```

### Problem N: Card preview doesn't show the gradient border at all

`ComponentPreview.tsx` line 227-236 renders the card with only:
- `backgroundColor`
- `borderRadius`
- `padding`
- `border` (solid CSS border)
- `boxShadow`

None of these reproduce the gradient border trick. You need an outer wrapper div.

**The fix — render gradient border cards with wrapper:**
```jsx
{primaryCard.gradientBorder ? (
  <div style={{
    background: primaryCard.gradientBorder.borderGradient,
    borderRadius: primaryCard.gradientBorder.borderRadius,
    padding: primaryCard.gradientBorder.borderWidth,
  }}>
    <div style={{
      backgroundColor: primaryCard.innerBackground || primaryCard.background || '#1e1e1e',
      borderRadius: `calc(${primaryCard.gradientBorder.borderRadius} - ${primaryCard.gradientBorder.borderWidth})`,
      padding: primaryCard.padding || '24px',
      color: ...,
    }}>
      <div className="space-y-2">
        <div className="text-sm font-semibold">Card Title</div>
        <div className="text-xs opacity-70">This is how cards look on {domain}.</div>
      </div>
    </div>
  </div>
) : (
  /* ... existing flat card render ... */
)}
```

### Problem O: `hasInnerCard` detection is too narrow

`computedExtractor.ts` line 124:
```js
const inner = el.querySelector('[class*="card" i], [class*="inner" i], [class*="content" i]');
```

On navarro, the inner element is `_inset_1tp55_277` (contains "inset", not "card", "inner", or "content"). The detection misses it.

**The fix — broaden inner detection and check for structural patterns:**
```js
const inner = el.querySelector(
  '[class*="card" i], [class*="inner" i], [class*="content" i], ' +
  '[class*="inset" i], [class*="body" i], [class*="wrapper" i]'
) || (
  // Fallback: find the first child with padding
  Array.from(el.children).find(child => {
    const cst = getComputedStyle(child);
    return parseFloat(cst.paddingTop) > 10;
  })
);
```

---

## 13. Card Extraction Strategy (Any Website)

### Common card architecture patterns

| Pattern | How to Detect | Where Styles Live |
|---|---|---|
| **Gradient border wrapper** (navarro) | Parent has gradient background + 1-3px padding + child fills rest | Wrapper background = border, child background = card fill |
| **Shadow card** (most SaaS) | `box-shadow` on the card element | Direct on card element |
| **Border card** (minimal sites) | `border: 1px solid ...` on card | Direct on card element |
| **Glass card** (premium sites) | `backdrop-filter: blur()` + semi-transparent bg | Direct on card, might need parent for context |
| **Nested frame** (agency sites) | Outer frame + inner content area with different radius | Both wrapper and inner contribute |

### Universal card extraction algorithm

```
1. FIND card elements:
   a. querySelectorAll('[class*="card" i], [class*="panel" i], article, ...')
   b. ALSO search for elements that LOOK like cards:
      - display: flex/grid children with background + border-radius + padding
      - Elements inside carousels/swipers
      - Repeating sibling elements with identical structure

2. WALK UP to find the visual wrapper:
   a. If card has transparent background → check parent (up to 3 levels)
   b. If parent has gradient background + small padding → it's a gradient-border wrapper
   c. If parent has box-shadow or border → include parent's styles

3. GET card styles from the RIGHT element:
   - background: from the visual wrapper or card itself
   - backgroundImage: check for gradient fills
   - borderRadius: from the outermost visible wrapper
   - boxShadow: can be on card OR wrapper
   - padding: from the CONTENT area (might be a child, not the card itself)
   - border: check for real CSS border AND gradient-border trick

4. GET the gradient border data (if applicable):
   - Parent's backgroundImage (the gradient)
   - Parent's padding (the "border width")
   - Parent's borderRadius
   - Check ::before/::after for hover glow effects

5. GET CSS custom properties:
   - Walk up ancestor elements checking inline `style` attributes
   - Parse `--variable: value` pairs
   - These often define card colors, radii, and border colors per-card

6. CLASSIFY the card pattern:
   - "gradient-border-wrapper" — gradient bg parent + padding trick
   - "shadow-float" — prominent box-shadow, no/subtle border
   - "border-card" — solid border, no/subtle shadow
   - "glass-card" — backdrop-filter + semi-transparent bg
   - "flat-surface" — just background color difference, no border/shadow
   - "nested-frame" — outer + inner with different styles
```

---

## 14. Navarro-Specific Card Checklist

- [ ] **Pattern**: gradient-border-wrapper (NOT a CSS border)
- [ ] **borderGradient**: `linear-gradient(140deg, rgb(255 255 255 / 15%) 0%, rgb(31 31 31 / 80%) 24%, rgb(255 255 255 / 13%) 80%, rgb(31 31 31 / 0%) 100%)`
- [ ] **borderWidth**: `1px` (wrapper padding)
- [ ] **borderRadius**: `34px` (on the wrapper, from `--ib-card-border-radius`)
- [ ] **cardBackground**: `linear-gradient(110deg, #1e1e1e 0%, rgba(11,11,11,1) 100%)` (from `--ib-card-color`)
- [ ] **cardHeight**: `710px` (fixed, not content-driven)
- [ ] **contentPadding**: `30px 20px 24px` (on `_inset_1tp55_277`)
- [ ] **slideWidth**: `408px` max-width
- [ ] **outerBorder**: `1px solid rgba(73, 73, 73, 0.6)` (on the swiper slide wrapper)
- [ ] **hoverGlow**: pseudo-elements with `opacity: 0 → 1` on hover
- [ ] **backgroundImage**: full-bleed project screenshot behind content
- [ ] **CSS Variables**: all card styles driven by `--ib-card-*` custom properties set inline

---

## 15. Summary — All Extraction Bugs

| # | Component | Bug | Root Cause | Impact |
|---|---|---|---|---|
| A | Button | Nav/header buttons skipped | `closest('nav, header') → continue` blanket skip | Primary CTA missed |
| B | Button | CSS Module classes not matched | Selectors need "btn"/"button" substring | No first-pass detection |
| C | Button | Floating CTA bar picked as button | `<button>` element matches, no size/position filter | Wrong button shown |
| D | Button | Gradient might not resolve | `background:` shorthand edge case | variant misclassified |
| E | Button | Hover states silently dropped | `el.matches()` fails + silent catch | No hover preview |
| F | Heading | letterSpacing not scaled with fontSize | Absolute px value applied to clamped font | Text overlaps/crashes |
| G | Heading | lineHeight not scaled | Same — absolute px from larger font | Spacing wrong |
| H | Heading | Duplicate heading sizes lost | Dedup by `fontSize-fontWeight` key | Missing entries |
| I | Heading | sampleText has whitespace junk | `textContent` includes `\n` from HTML | Messy preview text |
| J | Heading | Accent colors inside headings missed | Only captures parent h1 color | No #c6ff69 on "EU" |
| K | Card | Detection finds inner card, not visual wrapper | Selector hits `_card_*` not `_glowing-*` | Transparent background |
| L | Card | CSS variables invisible on wrong element | `getComputedStyle` resolves vars per-element | Missing gradient bg |
| M | Card | Gradient border completely undetected | Not a CSS `border` — it's a bg+padding trick | No border shown |
| N | Card | Preview can't render gradient borders | Only uses `border:` CSS property | Flat/invisible card |
| O | Card | Inner content detection too narrow | Only checks "card", "inner", "content" | Missing padding data |
