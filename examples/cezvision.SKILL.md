---
name: cezvision.ro-design-dna
description: Dark "void" software-agency system. Near-black navy canvases with a single electric cyan accent. Pill-shaped nav and buttons with slide-swap hover text. Em-scaled fluid typography in DM Sans only. Alternating dark and cool-gray bands, hairline borders, soft cyan radial glows, and quiet fade-up motion.
---

# CezVision Design DNA — High-Agency Frontend Skill

## 1. ACTIVE BASELINE CONFIGURATION

```
DESIGN_VARIANCE:  4   // Mostly symmetric. Left-aligned hero, 2-col split rows, 3-col service grid, 4-col process.
                      // Asymmetry is limited to a 1fr / 22em split, a drag-scroll rail, and offset ghost numerals.
MOTION_INTENSITY: 4   // CSS-only. Fade-up reveals, slide-swap button text, one marquee, one conic-ring border
                      // on the featured card, and a page curtain. No smooth-scroll lib, parallax or custom cursor.
VISUAL_DENSITY:   4   // Standard SaaS, leaning airy. Sections are 5-6em tall. Content is sparse, with one idea per band.
```

AI Instruction: These values are calibrated to CezVision's exact aesthetic. Use them as global variables to drive the logic in Sections 3 through 7. Adapt dynamically if the user requests variations.

Mood: a confident, quiet engineering studio. The page is a near-black navy "void" with one cyan accent (`--cyan`) used sparingly for emphasis words, numerals, active states, and glows. Everything else is white at reduced opacity. Headings are large, light-weight (400), and tightly tracked. Corners are either full pills or soft 0.75-1.25em radii. Borders are 1px hairlines at 4-12% white or cyan.

## 2. DEFAULT ARCHITECTURE & CONVENTIONS

* **Framework & Interactivity:** React or Next.js (App Router). Default to Server Components. Extract these as `'use client'` leaves: `<Reveal>` (IntersectionObserver), `<MobileMenu>`, `<DragRail>`, `<Marquee>` (measures its offset), `<BookingTrigger>`, `<PageCurtain>`, `<CursorGlowCard>`.
* **Styling Policy:** Tailwind CSS with tokens exposed through `:root` variables. The source is em-based. Root font-size is fluid, so almost every length is in `em`. Preserve that and avoid fixed px except for the breakpoints below.
* **ANTI-EMOJI POLICY [CRITICAL]:** NEVER use emojis anywhere. Use Phosphor (regular or light weight) or inline SVG. The site uses 16x16 arrow SVGs in buttons and 20x20 globe and login SVGs.
* **Icons:** Outlined, `strokeWidth` 1.5, `currentColor`, 1em square inside buttons. Arrow glyph points up-right or right. Icons never carry their own color.
* **Language:** Romanian copy with diacritics (ă, â, î, ș, ț). Keep diacritics in all placeholder text.
* **Responsiveness:** The container is full-width (no max-width), with `padding-inline: 5em` (90px at 1440). At `max-width: 991px` it becomes 20px and root font-size becomes 16px. A second collapse happens at 767px. Utility breakpoint at 900px for legal/privacy grids.

Root font-size is what makes the `em` system scale:

```css
body { font-size: min(1.25vw, 20px); line-height: 130%; font-weight: 400;
       font-family: "DM Sans", Arial, sans-serif; -webkit-font-smoothing: antialiased; overflow-x: hidden; }
@media (max-width: 991px) { body { font-size: 16px; } }
```

### :root tokens (canonical + derived, single namespace)

The first five are the site's exact `:root`. The rest are the literal values the site repeats, named once here. Always reference them by variable name.

```css
:root {
  /* canonical (exact) */
  --white: #fff;
  --black: #000;
  --cyan: #00E5FF;
  --cyan-dark: #0088CC;
  --deep-blue: #0066FF;

  /* surfaces (dark "void" mode is the default body.dark-mode) */
  --bg-void: rgb(13, 15, 22);          /* page / cta / header base */
  --bg-void-deep: rgb(7, 8, 11);       /* footer */
  --bg-void-top: rgb(15, 17, 23);      /* band gradient start */
  --bg-void-bottom: rgb(11, 13, 18);   /* band gradient end */
  --bg-band-a: rgb(20, 22, 36);        /* case-studies / reviews gradient ends */
  --bg-band-b: rgb(26, 28, 44);        /* gradient midpoint */
  --bg-marquee: rgb(18, 20, 30);
  --bg-dialog: rgb(17, 17, 19);
  --bg-consent: rgb(22, 24, 32);

  /* light-mode surfaces (non-dark-mode variant) */
  --bg-light: rgb(247, 247, 248);
  --bg-light-band: rgb(226, 228, 232);
  --bg-light-marquee: rgb(238, 239, 241);

  /* text */
  --text-primary: rgb(240, 240, 242);          /* default on void */
  --text-muted: rgba(240, 240, 242, 0.55);
  --text-faint: rgba(241, 241, 243, 0.32);
  --text-sub: rgba(241, 241, 243, 0.52);
  --text-on-cyan: rgb(13, 15, 22);             /* = --bg-void; text on cyan fills */
  --text-tag-light: rgb(98, 107, 122);

  /* cyan alpha ramp (borders, fills, glows) */
  --cyan-04: rgba(0, 229, 255, 0.04);
  --cyan-08: rgba(0, 229, 255, 0.08);
  --cyan-10: rgba(0, 229, 255, 0.1);
  --cyan-12: rgba(0, 229, 255, 0.12);
  --cyan-15: rgba(0, 229, 255, 0.15);
  --cyan-28: rgba(0, 229, 255, 0.28);
  --cyan-55: rgba(0, 229, 255, 0.55);
  --cyan-hover: rgb(51, 235, 255);             /* solid button hover bg */
  --cyan-text-dim: rgba(0, 229, 255, 0.7);

  /* white alpha ramp (glass, hairlines) */
  --glass-016: rgba(255, 255, 255, 0.016);
  --glass-03: rgba(255, 255, 255, 0.03);
  --glass-04: rgba(255, 255, 255, 0.04);
  --glass-08: rgba(255, 255, 255, 0.08);
  --line-05: rgba(255, 255, 255, 0.05);
  --line-06: rgba(255, 255, 255, 0.06);
  --line-10: rgba(255, 255, 255, 0.1);
  --line-14: rgba(255, 255, 255, 0.14);

  /* shape + motion */
  --radius-pill: 999px;
  --radius-card-lg: 1.25em;
  --radius-card: 1em;
  --radius-media: 0.75em;
  --radius-panel: 30px;
  --ease-curtain: cubic-bezier(0.76, 0, 0.24, 1);
  --shadow-panel: rgba(0, 0, 0, 0.5) 0px 30px 90px, rgba(255, 255, 255, 0.06) 0px 1px 0px inset;
  --shadow-soft: rgba(0, 0, 0, 0.1) 0px 4px 30px;
  --glow-cyan: rgba(0, 229, 255, 0.12) 0px 0px 16px;
  --glow-cyan-strong: rgba(0, 229, 255, 0.28) 0px 0px 24px;
}
```

### Tailwind v4 extension (maps to the variables above)

```css
@theme {
  --font-sans: "DM Sans", Arial, sans-serif;
  --color-cyan: var(--cyan);
  --color-cyan-dark: var(--cyan-dark);
  --color-deep-blue: var(--deep-blue);
  --color-void: var(--bg-void);
  --color-void-deep: var(--bg-void-deep);
  --color-band: var(--bg-light-band);
  --color-ink: var(--text-primary);
  --radius-panel: var(--radius-panel);
  --shadow-panel: var(--shadow-panel);
  --ease-curtain: var(--ease-curtain);
}
```

```js
// tailwind.config.js (v3 equivalent)
export default { theme: { extend: {
  fontFamily: { sans: ['"DM Sans"', 'Arial', 'sans-serif'] },
  colors: { cyan: 'var(--cyan)', 'cyan-dark': 'var(--cyan-dark)', 'deep-blue': 'var(--deep-blue)',
            void: 'var(--bg-void)', 'void-deep': 'var(--bg-void-deep)', ink: 'var(--text-primary)' },
  borderRadius: { panel: 'var(--radius-panel)' },
  boxShadow: { panel: 'var(--shadow-panel)', soft: 'var(--shadow-soft)' },
  transitionTimingFunction: { curtain: 'var(--ease-curtain)' },
}}}
```

### Font loading

```html
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,300;0,9..40,400;0,9..40,500;0,9..40,600;1,9..40,400&display=swap">
```

Weights in use are 300, 400, 500, 600, and 700 (for the language button only). Italic 400 is used only on `<em>` accent words.

## 3. DESIGN ENGINEERING DIRECTIVES (Site-Specific Bias Correction)

1. **Rule: Deterministic Typography.** DM Sans is the only family, with Arial as fallback. Headings are weight 400 with tight negative tracking and 100% line-height. Weight 500 appears only at h3 and below. Display scale (em of root, 18px at 1440):
   * h1 `5em` (90px), `-0.03em`, lh 100%, w400.
   * h2 `3em` (54px), `-0.025em`, lh 100%, w400, `width: 70%`.
   * h3 `1.75em` (31.5px), w500, `-0.015em`, lh 110%.
   * h5 `1.5em`.
   * Body `1em`, lh 130%. Lead `1.2em`, lh 130%.
   * Micro labels: `0.55em` to `0.72em`, uppercase, tracking `0.1em` to `0.3em`.
   * **Anti-pattern:** Inter, Space Grotesk, Playfair, or any serif or mono. Bold (700+) headings. Centered, multi-weight hero stacks. Heading line-height above 1.1.
2. **Rule: Color Calibration.** There is one accent, `--cyan`. `--cyan-dark` and `--deep-blue` appear only inside glows and gradient tails, never as flat fills. Text on void is `--text-primary`, never pure `--white`, except footer links and emphasized lead lines. Text on cyan fills is `--text-on-cyan`.
   * **Anti-pattern:** purple, pink, orange, multi-accent palettes, rainbow gradients, pure `#000` page backgrounds in dark mode (the footer is `--bg-void-deep`), white text on cyan.
3. **Rule: Layout Structure.** Sections are full-bleed bands (`.leftclick-section`, a centered flex column) with alternating backgrounds. Content sits in `.common-wrap` (full-width, `padding-inline: 5em`). Order is: hero, marquee, about, case-studies rail, about-us split, services grid, process, CTA, footer. Separation comes from background shifts and 1px hairlines, never boxes around sections.
   * **Anti-pattern:** max-width centered 1200px wrappers, section dividers drawn as thick lines, full-page single color.
4. **Rule: Materiality & Shadows.** Dark-mode surfaces are glass: `--glass-04` or `--glass-016` fills, a 1px border (`--line-05` to `--line-10`, or cyan at 0.1-0.28), and `backdrop-filter: blur(10px)`. Floating panels use `--shadow-panel` only (30px 90px black plus a 1px inset top highlight). Process cards use `--shadow-soft`. Glow shadows are cyan, never gray.
   * **Anti-pattern:** Material-style drop shadows (0 2px 4px), colored non-cyan shadows, opaque gray cards on void, neumorphism.
5. **Rule: Radius Hierarchy.** Pills (`999px` or `2em`) for nav, buttons, tags, and badges. `100%` for icon circles. `0.75em` for media thumbs. `1em` to `1.25em` for cards. `30px` for floating menu panels. `20px` for menu rows.
   * **Anti-pattern:** 4-8px radii on buttons, sharp corners, mixing 12px and 16px ad hoc.
6. **Rule: Interactive States.** Every interactive element transitions at 0.2s (links, nav, pills, borders) or 0.3s (text-swap, icon-swap) or 0.4s (image scale, overlays). Hover vocabulary is limited to:
   * `translateY(-1px)` plus a background lift (nav, menu rows).
   * An underline that scales in (`scaleX(0.6)` to `1`).
   * An opacity drop to 0.6-0.85 (inline links, light buttons) or a lift to 1 (footer links).
   * Text slide-swap in buttons.
   * Image `scale(1.03)`.
   * Overlay fade (service cards).
   * Focus-visible mirrors hover. Never use `outline: none` without an equivalent visible state.
7. **Rule: Dark-first Mode.** The default is `body.dark-mode`. Light variants exist (`--bg-light` and `--bg-light-band` with black text), but new pages should be dark unless asked. In dark mode, emphasized words (`<em>`) become italic `--cyan`.
8. **Rule: Copy Tone.** Short declarative Romanian sentences, with a period at the end of headings ("Platforme livate."). Headings use manual line breaks (`white-space: pre-line`). Numbered kicker chips like "01" appear before section titles.

## 4. COMPONENT RECIPES (Copy-Paste Ready)

### 4.1 Primary Button (pill with icon dot and slide-swap text)

Dependencies: `--cyan`, `--text-on-cyan`, `--bg-void`, `--cyan-hover`. Dark-mode default is a cyan pill with a void-colored circle holding a cyan arrow.

```html
<a class="btn" href="#">
  <span class="btn-text-wrap">
    <span class="btn-text">Hai să vorbim</span>
    <span class="btn-text btn-text-hover">Hai să vorbim</span>
  </span>
  <span class="btn-icon-box">
    <svg class="btn-icon" viewBox="0 0 16 16"><path d="M3 8h10M9 4l4 4-4 4" stroke="currentColor" stroke-width="1.5" fill="none"/></svg>
    <svg class="btn-icon-hover" viewBox="0 0 16 16"><path d="M3 8h10M9 4l4 4-4 4" stroke="currentColor" stroke-width="1.5" fill="none"/></svg>
  </span>
</a>
```

```css
.btn { display: inline-flex; align-items: center; gap: 1em; padding: 0.2em 0.25em 0.2em 1em;
  background-color: var(--cyan); color: var(--text-on-cyan); border: none; border-radius: 2em;
  font-family: "DM Sans", Arial, sans-serif; font-size: 1em; cursor: pointer; text-decoration: none;
  transition: opacity 0.2s; }
.btn:hover { background-color: var(--cyan-hover); opacity: 0.85; }
.btn-text-wrap { display: flex; flex-flow: column; align-items: center; justify-content: center; overflow: hidden; position: relative; }
.btn-text { transition: transform 0.3s; }
.btn-text-hover { position: absolute; transform: translate3d(0, 100%, 0); transform-style: preserve-3d; }
.btn:hover .btn-text { transform: translate3d(0, -100%, 0); }
.btn:hover .btn-text-hover { transform: translateZ(0); transition: transform 0.3s; }
.btn-icon-box { display: flex; align-items: center; justify-content: center; position: relative; overflow: hidden;
  width: 2.25em; height: 2.25em; flex-shrink: 0; border-radius: 100%;
  background-color: var(--bg-void); color: var(--cyan); }
.btn-icon { width: 1em; transition: transform 0.3s; }
.btn-icon-hover { position: absolute; width: 1em; transform: translate(-200%); transition: transform 0.3s; }
.btn:hover .btn-icon { transform: translate(200%); }
.btn:hover .btn-icon-hover { transform: translate(0); }
.header-cta { font-size: 0.85em; }
.hero-btn, .cta-btn-wrap { font-size: min(1vw, 16px); }   /* 16px at 991px and below */
```

Light-mode variant (non-dark): `.btn { background: var(--black); color: var(--white) }`, `.btn-icon-box { background: var(--white); color: var(--black) }`, `.btn.btn-light { background: var(--white); color: var(--black) }`.

### 4.2 Outline CTA (glow, inside the CTA band)

```css
.cta-section .btn.btn-outline { background: transparent; border: 1px solid var(--cyan-55); color: var(--cyan);
  box-shadow: var(--glow-cyan), transparent 0 0 0 0 inset;
  transition: background 0.22s, color 0.22s, box-shadow 0.22s, border-color 0.22s; }
.cta-section .btn.btn-outline:hover { background: var(--cyan); border-color: var(--cyan); color: var(--text-on-cyan);
  box-shadow: var(--glow-cyan-strong); }
.cta-section .btn.btn-outline .btn-icon-box { background-color: var(--cyan-12); color: var(--cyan); transition: background 0.22s, color 0.22s; }
.cta-section .btn.btn-outline:hover .btn-icon-box { background-color: rgba(13, 15, 22, 0.18); color: var(--text-on-cyan); }
@media (max-width: 767px) { .cta-section .btn.btn-outline { width: 100%; justify-content: center; } }
```

### 4.3 Floating Pill Navigation

The header is a flat band (`--bg-void` at 0.82 alpha plus `blur(18px)` in dark mode), not sticky. The nav is a pill capsule of pill links. A cyan hairline sits under the header.

```css
.header-wrap { padding: 0.85em 0; position: relative; z-index: 1001;
  background-color: rgba(13, 15, 22, 0.82); backdrop-filter: blur(18px); }
.header-wrap::after { content: ""; position: absolute; inset: auto 0 0 0; height: 1px; opacity: 0.9;
  background: linear-gradient(var(--cyan-04), transparent), linear-gradient(rgba(0,229,255,.2), rgba(0,229,255,0)); }
.header-inner { display: flex; align-items: center; justify-content: space-between; gap: 1.25em; width: 100%; }
.main-logo { display: flex; align-items: center; flex-shrink: 0; width: 7em; }
.nav-wrap, .header-utility { display: flex; align-items: center; gap: 0.35em; padding: 0.35em;
  background: var(--glass-04); border: 1px solid var(--cyan-12); border-radius: var(--radius-pill); }
.header-actions { display: flex; align-items: center; justify-content: flex-end; gap: 1em; }
.nav-link { position: relative; padding: 0.8em 1.05em; font-size: 0.78em; line-height: 1; white-space: nowrap;
  color: var(--text-primary); border-radius: var(--radius-pill);
  transition: background-color 0.2s, color 0.2s, opacity 0.2s, transform 0.2s; }
.nav-link:hover { background: rgba(255,255,255,0.06); transform: translateY(-1px); }
.nav-link:focus, .nav-link:focus-visible, .nav-link:active { background: rgba(255,255,255,0.06); outline: none; }
.nav-link::after { content: ""; position: absolute; left: 1.05em; right: 1.05em; bottom: 0.5em; height: 1px;
  background: rgba(0,229,255,0.8); opacity: 0; transform: scaleX(0.6); transform-origin: center;
  transition: opacity 0.2s, transform 0.2s; }
.nav-link:hover::after, .nav-link:focus-visible::after, .nav-link:active::after { opacity: 0.35; transform: scaleX(1); }
.header-utility-sep { width: 1px; height: 1em; background: var(--line-14); }
.lang-btn-globe { width: 1em; height: 1em; flex-shrink: 0; opacity: 0.75; }
@media (max-width: 991px) { .header-actions, .nav-wrap { display: none; } .menu-btn { display: flex; }
  .main-logo { width: 9.5em; } .header-wrap { padding: 20px 0; } }
```

### 4.4 Hamburger and Full-screen Mobile Menu

```css
.menu-btn { display: none; flex-direction: column; justify-content: center; gap: 6px; width: 48px; height: 48px;
  padding: 8px; background: none; border: none; cursor: pointer; position: relative; z-index: 1000; }
.menu-bar { display: block; width: 100%; height: 2px; border-radius: 1px; background-color: var(--text-primary);
  transition: transform 0.3s, opacity 0.3s; }
.menu-btn.active .menu-bar:first-child { transform: translateY(8px) rotate(45deg); }
.menu-btn.active .menu-bar:nth-child(2) { opacity: 0; }
.menu-btn.active .menu-bar:nth-child(3) { transform: translateY(-8px) rotate(-45deg); }

.mobile-menu { position: fixed; inset: 0; z-index: 999; display: flex; align-items: center; justify-content: center;
  background: radial-gradient(circle at center top, rgba(255,255,255,0.12), transparent 34%), rgba(8,10,14,0.62);
  backdrop-filter: blur(26px) saturate(150%); opacity: 0; visibility: hidden; pointer-events: none;
  transition: opacity 0.28s, visibility 0.28s; }
.mobile-menu.open { opacity: 1; visibility: visible; pointer-events: auto; }
.mobile-menu-panel { display: flex; flex-direction: column; gap: 1.35em; min-width: min(92vw, 24rem); padding: 1.1em;
  background: linear-gradient(var(--glass-04), var(--glass-016)), rgba(15,17,24,0.58);
  border: 1px solid var(--glass-08); border-radius: var(--radius-panel); box-shadow: var(--shadow-panel); }
.mobile-menu-top { display: flex; align-items: center; justify-content: space-between; gap: 1em; }
.mobile-menu-close { position: relative; display: inline-flex; align-items: center; justify-content: center;
  width: 3rem; height: 3rem; border-radius: var(--radius-pill); cursor: pointer;
  background: var(--glass-04); border: 1px solid var(--glass-08);
  transition: transform 0.2s, background-color 0.2s, border-color 0.2s; }
.mobile-menu-close:hover { background: var(--glass-08); border-color: var(--line-14); transform: translateY(-1px); }
.mobile-menu-close span { position: absolute; width: 1rem; height: 1.5px; border-radius: 999px; background: var(--white); }
.mobile-menu-close span:first-child { transform: rotate(45deg); } .mobile-menu-close span:last-child { transform: rotate(-45deg); }
.mobile-menu-nav { display: flex; flex-direction: column; gap: 0.7em; }
.mobile-menu-link { display: flex; align-items: center; justify-content: space-between; width: 100%;
  padding: 1.02em 1.05em; border-radius: 20px; font-size: 1.05rem; font-weight: 500; letter-spacing: -0.01em;
  color: var(--text-primary); background: var(--glass-04); border: 1px solid var(--line-06);
  transition: transform 0.2s, border-color 0.2s, background-color 0.2s, box-shadow 0.2s; }
.mobile-menu-link:hover { background: var(--glass-08); border-color: rgba(255,255,255,0.12);
  box-shadow: rgba(255,255,255,0.08) 0 1px inset; transform: translateY(-1px); }
.mobile-menu-link-index, .mobile-menu-link-arrow { font-size: 0.7rem; letter-spacing: 0.16em; text-transform: uppercase;
  color: rgba(255,255,255,0.56); }
.mobile-menu-link-text { flex: 1 1 0%; padding: 0 0.9em; }
.mobile-menu-link--accent { background: var(--cyan-10); border-color: var(--cyan-28); color: var(--cyan); }
.mobile-menu-link--accent:hover { background: rgba(0,229,255,0.16); border-color: rgba(0,229,255,0.4); }
.mobile-menu-link--accent .mobile-menu-link-index, .mobile-menu-link--accent .mobile-menu-link-arrow { color: rgba(0,229,255,0.75); }
.mobile-menu-footer { display: flex; flex-direction: column; gap: 1em; }
.mobile-menu-cta { font-size: 1rem; justify-content: space-between; width: 100%; }
```

Menu row markup: `[index "01"] [text "De ce noi"] [arrow "→"]`. The accent row is the last item (a utility link such as "Calculează cât pierzi").

### 4.5 Language Button (utility, in header capsule)

```css
.header-utility .lang-btn { display: inline-flex; align-items: center; gap: 0.55em; padding: 0.8em 1.05em;
  font-size: 0.78em; font-weight: 500; letter-spacing: 0.04em; line-height: 1; color: var(--text-primary);
  background: transparent; border: 0; border-radius: var(--radius-pill); box-shadow: none; cursor: pointer;
  transition: background 0.2s, border-color 0.2s, box-shadow 0.2s; }
.header-utility .lang-btn:hover { background: rgba(255,255,255,0.06); }
/* standalone (inside mobile menu) */
.lang-btn { display: inline-flex; align-items: center; justify-content: center; gap: 0.55em; height: 2.6em; padding: 0 1.1em;
  font-size: 0.78em; font-weight: 700; letter-spacing: 0.06em; color: rgba(255,255,255,0.9);
  background: rgba(30,32,40,0.72); backdrop-filter: blur(12px); border: 1px solid var(--line-10);
  border-radius: 14px; box-shadow: rgba(0,0,0,0.25) 0 2px 12px; overflow: hidden; cursor: pointer; }
.lang-btn:hover { background: rgba(40,42,54,0.88); border-color: rgba(255,255,255,0.18); box-shadow: rgba(0,0,0,0.35) 0 4px 20px; }
```

### 4.6 Hero (left-aligned, bottom-anchored, void gradient)

```css
.hero-wrap { justify-content: flex-end; min-height: calc(100svh - 7.75em); padding: 5em 0 2.5em; position: relative; }
.hero-wrap::before { content: ""; position: absolute; inset: 0; pointer-events: none; z-index: 0;
  background: radial-gradient(circle at 50% 0%, rgba(0,229,255,0.12) 0px, rgba(0,136,204,0.08) 22%, rgba(13,15,22,0.96) 58%, var(--bg-void)); }
.hero-gradient-bg { background: radial-gradient(100% 60% at 50% 0%, rgba(0,229,255,0.22), rgba(0,136,204,0.12) 30%, rgba(13,15,22,0) 70%),
                                radial-gradient(60% 40% at 80% 80%, rgba(0,136,204,0.08) 0%, transparent 60%), var(--bg-void); }
/* 80px vertical grid lines, applied inline on .absolute-full inside .section-bg */
.hero-grid { background-image: repeating-linear-gradient(to right, rgba(255,255,255,0.03) 0px, rgba(255,255,255,0.03) 1px, transparent 1px, transparent 80px);
             background-size: 80px 100%; }
.section-bg { position: absolute; inset: 0 auto auto 0; display: flex; width: 100%; height: 100%; z-index: 1; }
.hero-inner { position: relative; z-index: 1; display: flex; flex-flow: column; width: 100%; }
.hero-title { width: 100%; margin-bottom: 0.75em; }
.hero-title em { font-style: italic; color: var(--cyan); }
@media (max-width: 991px) { .hero-wrap { min-height: auto; padding: 48px 0 32px; } }
```

Hero heading pattern: "Software construit **să accelereze** afacerea ta." The key phrase is wrapped in `<em>`. Below it is a lead line plus one `.btn`. There is no hero image, only glow and grid.

### 4.7 Section Eyebrow ("super-headline" numbered chip)

```css
.super-headline { display: inline-flex; align-items: center; gap: 1em; width: max-content;
  padding: 0.25em 1em 0.25em 0.25em; font-size: min(1vw, 16px); border-radius: 6.25em;
  background-color: var(--cyan-08); border: 1px solid var(--cyan-15); color: var(--cyan); }
.super-headline-num { display: flex; align-items: center; justify-content: center; width: 2em; height: 2em;
  border-radius: 100%; background-color: var(--cyan); color: var(--text-on-cyan); }
@media (max-width: 991px) { .super-headline { font-size: 13px; } }
```

### 4.8 Logo Marquee

```css
.marquee-section { display: flex; flex-direction: row; align-items: center; overflow: hidden; width: 100%;
  padding: 1.5em 0; background-color: var(--bg-marquee);
  border-top: 1px solid var(--cyan-08); border-bottom: 1px solid var(--cyan-08); }
.marquee-label { padding-right: 2em; font-size: 0.55em; font-weight: 500; letter-spacing: 0.1em; text-transform: uppercase;
  white-space: nowrap; color: rgba(255,255,255,0.55); }
.marquee-wrap { flex: 1 1 0%; min-width: 0; overflow: hidden;
  mask-image: linear-gradient(90deg, transparent 0, #000 10%, #000 90%, transparent); }
.marquee-track { display: flex; width: max-content; animation: marqueeScroll 25s linear infinite; }
```

`--marquee-offset` is set inline in px (the width of one logo set). The fallback is `-50%`. Duplicate the logo list once so the loop is seamless.

### 4.9 Case-study Card (rail item) and Featured Ring

```css
.case-studies-scroll-wrap { margin-top: 4em; width: 100%; overflow: auto hidden; cursor: grab; scrollbar-width: none;
  overscroll-behavior-x: contain;
  mask-image: linear-gradient(90deg, transparent 0, #000 8%, #000 92%, transparent 100%); }
.case-studies-scroll-wrap::-webkit-scrollbar { display: none; }
.case-studies-scroll-wrap.is-dragging { cursor: grabbing; }
.case-studies-scroll-wrap.is-dragging .case-studies-card { pointer-events: none; }
.case-studies-track { display: flex; gap: 1.5em; width: max-content; }
.case-studies-card { position: relative; display: flex; flex-flow: column; flex-shrink: 0; gap: 1em; width: 26em;
  color: var(--text-primary); text-decoration: none; cursor: pointer; }
.case-studies-card-thumb { position: relative; width: 100%; aspect-ratio: 4 / 3; border-radius: 0.75em; overflow: hidden; }
.case-studies-card-img { width: 100%; height: 100%; object-fit: cover; border-radius: 0.75em; filter: brightness(0.9);
  transition: transform 0.4s; }
.case-studies-card:hover .case-studies-card-img { transform: scale(1.03); }
.case-studies-card-category { position: absolute; top: 0.85em; right: 0.85em; padding: 0.35em 0.85em; border-radius: 2em;
  font-size: 0.65em; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase;
  color: var(--white); background: rgba(0,0,0,0.55); }
.case-studies-card-info { display: flex; flex-direction: column; gap: 0.5em; }
.case-studies-card-name { font-size: 1.125em; font-weight: 500; }
.case-studies-card-tags { display: flex; flex-wrap: wrap; gap: 0.4em; }
.case-studies-card-tag { padding: 0.3em 0.8em; border-radius: 2em; font-size: 0.7em; font-weight: 500;
  letter-spacing: 0.05em; text-transform: uppercase; background: var(--cyan-08); color: var(--cyan-text-dim); }
@media (max-width: 991px) { .case-studies-card { width: 80vw; } .case-studies-scroll-wrap { margin-top: 32px; } }
```

Featured variant (animated conic border plus sheen plus cyan dot). See Section 5 for the keyframes.

```css
@property --featured-angle { syntax: "<angle>"; inherits: false; initial-value: 0deg; }
.case-studies-card--featured .case-studies-card-thumb::after { content: ""; position: absolute; inset: 0; z-index: 2;
  padding: 1px; border-radius: 0.75em; pointer-events: none;
  background: conic-gradient(from var(--featured-angle), transparent 0% 8%, rgba(0,229,255,.9) 18%, rgba(255,255,255,.9) 22%, rgba(0,229,255,.9) 26%, transparent 36% 100%),
              linear-gradient(#ffffff29, #ffffff29);
  mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0);
  animation: featuredRing 5s linear infinite; }
.case-studies-card--featured .case-studies-card-thumb::before { content: ""; position: absolute; inset: 0; z-index: 1; pointer-events: none;
  background: linear-gradient(115deg, transparent 40%, rgba(255,255,255,0.12) 50%, transparent 60%);
  transform: translate(-130%); animation: featuredSheen 5s ease-in-out infinite; }
.case-studies-card--featured .case-studies-card-name::after { content: ""; display: inline-block; width: 0.35em; height: 0.35em;
  margin-left: 0.5em; vertical-align: middle; border-radius: 50%; background: var(--cyan); }
```

### 4.10 Service Card (image tile with overlay swap)

3-col grid of square tiles. At rest a dark scrim hides the photo; on hover the scrim fades out and text turns white.

```css
.service-card-wrap { display: grid; grid-template-columns: 1fr 1fr 1fr; grid-auto-columns: 1fr; margin-top: 4.2em; width: 100%; position: relative; }
.service-card { position: relative; display: flex; align-items: center; justify-content: center; aspect-ratio: 1 / 1;
  padding: 5em; overflow: hidden; }
.service-card-thumb { position: absolute; inset: 0 auto auto 0; width: 100%; height: 100%; }
.service-card-thumb-img { width: 100%; height: 100%; object-fit: cover; }
.service-card-thumb-overlay { position: absolute; inset: 0 auto auto 0; width: 100%; height: 100%; background-color: var(--black); opacity: 0.4; }
.service-card-overlay { position: absolute; inset: 0 auto auto 0; width: 100%; height: 100%;
  background-color: rgba(0,0,0,0.75); transition: opacity 0.4s; }
.service-card:hover .service-card-overlay { opacity: 0; }
.service-card-content-wrap { position: relative; z-index: 1; width: 100%; margin-bottom: 1em; text-align: center;
  color: var(--text-primary); transition: color 0.4s; }
.service-card:hover .service-card-content-wrap, .service-card:hover .h3 { color: var(--white); }
.service-card-tag-wrap { display: flex; flex-flow: wrap; justify-content: center; gap: 0.5em; margin-top: 1em; position: relative; width: 100%; }
.service-card-tag { padding: 0.4em 0.85em; border-radius: 6.5em; font-size: 0.8em; color: var(--text-primary);
  background-color: var(--cyan-10); transition: background-color 0.4s, color 0.4s; }
.service-card:hover .service-card-tag { background-color: rgba(255,255,255,0.2); color: var(--white); }
@media (max-width: 991px) { .service-card-wrap { grid-template-columns: 1fr; margin-top: 32px; }
  .service-card { padding: 24px; } .service-card-overlay { opacity: 0; } }
```

### 4.11 Process Step Card (glass, cursor glow, gradient border, ghost numeral)

```css
.process-steps { display: grid; grid-template-columns: repeat(4, 1fr); gap: 1.5em; margin-top: 3em; }
.process-step { position: relative; overflow: hidden; padding: 1.5em; border-radius: 1em;
  background: var(--glass-016); border: 1px solid var(--line-05); box-shadow: var(--shadow-soft); backdrop-filter: blur(10px); }
.process-step-num { display: flex; align-items: center; justify-content: center; width: 2em; height: 2em; margin-bottom: 1em;
  border-radius: 50%; font-size: 0.75em; font-weight: 500; background: var(--cyan); color: var(--text-on-cyan); }
.process-step-title { margin-bottom: 0.5em; font-size: 1.1em; font-weight: 500; }
@media (max-width: 991px) { .process-steps { grid-template-columns: 1fr 1fr; } }
@media (max-width: 767px) { .process-steps { grid-template-columns: 1fr; } .process-step { padding: 1.25em; } }
```

Three absolute decorative layers sit inside each card (z-index 0, pointer-events none):

```html
<div style="position:absolute;inset:0;pointer-events:none;z-index:0;background:radial-gradient(500px at 0px 0px, rgba(0,229,255,0.08), transparent 80%)"></div> <!-- JS moves 0px 0px to the cursor -->
<div style="position:absolute;inset:0;border-radius:inherit;padding:1px;pointer-events:none;mask:linear-gradient(#fff 0 0) content-box exclude, linear-gradient(#fff 0 0)"></div> <!-- border glow: add a radial/linear gradient background -->
<div style="font-size:clamp(3.5rem,15vw,5rem);font-weight:900;line-height:.8;color:var(--cyan);opacity:.08;transform:translateX(10px) translateY(-10px);pointer-events:none;user-select:none">01</div> <!-- ghost numeral -->
```

### 4.12 Stats Card and Split Row

```css
.team-split { display: grid; grid-template-columns: minmax(0, 1fr) 22em; gap: 4em; align-items: center; width: 100%; }
.team-split-text { display: flex; flex-flow: column; gap: 1rem; max-width: 38em; justify-self: start; }
.team-copy-panel { display: flex; flex-direction: column; gap: 0.75rem; margin-top: 0.9rem; max-width: 34rem; padding: 0.5rem 0; }
.team-stats-card { display: flex; flex-flow: column; justify-content: center; width: 100%; padding: 0.5em 1.75em;
  border-radius: 1em; background: var(--glass-03); border: 1px solid var(--glass-08); }
.team-stat-value { font-size: 2.6em; font-weight: 500; letter-spacing: -0.025em; line-height: 1; color: var(--cyan); }
.team-stat-label { margin-top: 0.4em; font-size: 0.95em; color: var(--text-muted); }
.team-content-title { color: var(--cyan-text-dim); }
@media (max-width: 991px) { .team-split { grid-template-columns: 1fr; gap: 18px; } .team-stats-card { max-width: 26rem; } }
@media (max-width: 767px) { .team-copy-panel { border-left: 2px solid var(--cyan-28); padding: 0.85rem 1rem 0.85rem 1.1rem;
  border-radius: 0; background: transparent; margin-top: 0; }
  .team-stat-value { font-size: 30px; } .team-stat-label { font-size: 14px; } .team-stat { padding: 1.1em 0; } }
```

Rows inside the stats card are separated by hairlines. Use `border-top: 1px solid var(--glass-08)` on rows after the first.

### 4.13 About Row (2-col text and media)

```css
.about-row { display: grid; grid-template-columns: 1fr minmax(18rem, 0.9fr); gap: 4em; align-items: center; width: 100%; }
.about-left .lead-text { max-width: 28rem; }
@media (max-width: 991px) { .about-row { grid-template-columns: 1fr; gap: 24px; }
  .about-left { gap: 16px; } .about-left .h2 { font-size: 32px; line-height: 1.08; }
  .about-thumb-img { aspect-ratio: auto; height: 220px; max-height: 40vh; } }
```

### 4.14 CTA Band

```css
.cta-section { position: relative; overflow: hidden; padding: 6em 0; background: var(--bg-void); }
.cta-glow { position: absolute; inset: 0; pointer-events: none;
  background: radial-gradient(70% 55% at 50% 55%, rgba(0,229,255,0.13) 0%, rgba(0,180,210,0.06) 40%, transparent 70%); }
.cta-inner { display: flex; flex-direction: column; align-items: center; gap: 1.25em; text-align: center; }
.cta-divider { width: 3em; height: 1px; margin-bottom: 0.25em;
  background: linear-gradient(90deg, transparent, var(--cyan-55), transparent); }
.cta-heading { width: 100%; text-align: center; white-space: pre-line; color: var(--text-primary); }
.cta-heading em { font-style: italic; color: var(--cyan); }
.cta-sub { max-width: 28em; text-align: center; color: var(--text-sub); }
.cta-social-proof { margin-top: -0.25em; font-size: 0.72em; letter-spacing: 0.04em; text-align: center; color: var(--text-faint); }
@media (max-width: 991px) { .cta-section { padding: 48px 0; } }
@media (max-width: 767px) { .cta-section { padding: 64px 0; } .cta-heading { font-size: 32px; line-height: 1.15; }
  .cta-sub { font-size: 15px; max-width: 100%; } .cta-btn-wrap { font-size: 15px; width: 100%; } .cta-social-proof { font-size: 11px; margin-top: 0; } }
```

### 4.15 Footer (centered, spaced-caps)

```css
.footer-centered-section { position: relative; overflow: hidden; width: 100%; padding: 6em 0 3.5em;
  background-color: var(--bg-void-deep); color: var(--white); }
.footer-centered-inner { display: flex; flex-flow: column; align-items: center; width: 100%; }
.footer-logo-wrap { display: flex; margin-bottom: 4.5em; }
.footer-logo-img { height: 3.25em; width: auto; object-fit: contain; transition: opacity 0.3s; }
.footer-logo-wrap:hover .footer-logo-img { opacity: 0.8; }
.footer-centered-nav { display: flex; flex-wrap: wrap; justify-content: center; gap: 4em; margin-bottom: 3em; }
.footer-nav-link { font-size: 0.9em; font-weight: 500; letter-spacing: 0.3em; text-transform: uppercase; color: var(--white);
  opacity: 0.55; transition: opacity 0.2s; }
.footer-contact-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 2.5em; margin-bottom: 4em; }
.footer-icon-link { display: flex; color: var(--white); opacity: 0.45; transition: opacity 0.2s; }
.footer-phone-link { font-size: 1.1em; letter-spacing: 0.08em; font-variant-numeric: tabular-nums; color: var(--white); opacity: 0.6; transition: opacity 0.2s; }
.footer-nav-link:hover, .footer-icon-link:hover, .footer-phone-link:hover, .footer-legal-link:hover { opacity: 1; }
.footer-hr { width: 100%; height: 1px; margin: 0; background-color: var(--glass-04); }
.footer-company-info, .footer-copyright, .footer-legal-link, .footer-legal-sep { font-size: 0.65em; letter-spacing: 0.2em;
  text-transform: uppercase; color: var(--white); opacity: 0.6; }
.footer-company-info { width: 100%; padding: 2.5em 0; text-align: center; }
.footer-bottom-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 1.5em; width: 100%; padding-top: 2.5em; }
.footer-legal-wrap { display: flex; align-items: center; gap: 1.5em; }
.footer-location { font-size: 0.65em; letter-spacing: 0.2em; text-transform: uppercase; color: rgb(26, 176, 198); opacity: 0.9; }
@media (max-width: 991px) { .footer-bottom-row { flex-direction: column; justify-content: center; }
  .footer-company-info { line-height: 2em; } .footer-copyright { padding-bottom: 2em; } }
```

### 4.16 Dialog, Consent Bar, Privacy Card

```css
.cal-overlay { position: fixed; inset: 0; z-index: 1000; display: flex; align-items: center; justify-content: center; background: rgba(0,0,0,0.7); }
.cal-dialog { position: relative; width: 92vw; max-width: 900px; height: 90vh; max-height: 720px; overflow: hidden;
  border-radius: 1em; background: var(--bg-dialog); }
.cal-close { position: absolute; top: 1em; right: 1em; z-index: 1; display: flex; align-items: center; justify-content: center;
  width: 2.25em; height: 2.25em; border: none; border-radius: 100%; cursor: pointer;
  color: rgba(255,255,255,0.7); background: var(--glass-08); transition: background 0.15s; }
.cv-consent { position: fixed; left: 0; right: 0; bottom: 0; z-index: 1000; display: flex; align-items: center; justify-content: center; gap: 16px;
  padding: 10px max(16px, calc((100% - 760px) / 2)) calc(10px + env(safe-area-inset-bottom));
  background: var(--bg-consent); color: var(--text-primary); border-top: 1px solid rgba(0,229,255,0.2);
  box-shadow: rgba(0,0,0,0.8) 0 -12px 30px -16px; font: 400 13px / 1.35 "DM Sans", Arial, sans-serif; }
.cv-consent a { color: var(--cyan); text-decoration: underline; }
.cv-consent-btns button { min-height: 40px; padding: 0 14px; border-radius: 999px; border: 1px solid rgba(255,255,255,0.2);
  background: transparent; color: inherit; font: inherit; cursor: pointer; }
.cv-consent-btns button.ok { background: var(--cyan); border-color: var(--cyan); color: var(--text-on-cyan); font-weight: 500; }
@media (min-width: 992px) { .cv-consent { font-size: 14px; } }
.privacy-card { padding: 1.5em 1.45em; border-radius: var(--radius-card-lg); background: var(--glass-04);
  border: 1px solid var(--cyan-10); backdrop-filter: blur(10px); }
.privacy-card p { font-size: 0.98em; line-height: 1.7; color: rgba(255,255,255,0.72); }
```

### 4.17 Inline link and Kicker

```css
.inline-link { color: inherit; text-decoration: underline; text-underline-offset: 2px; transition: opacity 0.2s; }
.inline-link:hover { opacity: 0.6; }
.privacy-kicker { margin-bottom: 1.25em; font-size: 0.8em; letter-spacing: 0.3em; text-transform: uppercase; color: var(--cyan); }
```

## 5. ANIMATION & MOTION SYSTEM

* **JS Libraries:** None detected. The site is CSS-only plus a native `IntersectionObserver` (confirmed present). No GSAP, Lenis, Locomotive, or Framer Motion. Do not add them. Nothing needs installing. Scroll behavior is native (`scroll-behavior: auto`).
* **Smooth Scroll:** None. Default browser scroll.
* **Custom Cursor:** None. The only pointer-reactive effect is the radial glow inside process cards (see below).
* **Preloader:** None. The page-curtain handles route transitions only.

### Keyframes (complete set)

```css
@keyframes marqueeScroll { 0% { transform: translate(0px); } 100% { transform: translate(var(--marquee-offset, -50%)); } }
@keyframes featuredRing { 100% { --featured-angle: 360deg; } }
@keyframes featuredSheen { 0%, 55% { transform: translate(-130%); } 90%, 100% { transform: translate(130%); } }
@keyframes pageCurtainCover { 0% { transform: translate3d(0px, 100%, 0px); } 100% { transform: translateZ(0px); } }
@keyframes pageCurtainReveal { 0% { transform: translateZ(0px); } 100% { transform: translate3d(0px, -100%, 0px); } }
@keyframes pageEnter { 0% { opacity: 0; transform: translate3d(0px, 2.5em, 0px); } 100% { opacity: 1; transform: none; } }
```

### Entrance reveal (scroll-triggered fade-up)

The source sets inline `opacity: 0; transform: translateY(30px)` on `.super-headline`, `h2`, `.team-copy-panel`, and `.team-split-stats`. Elements flip to `opacity: 1; transform: none` once they intersect. The duration and easing are not in the extracted CSS, so use the values below as the implementation choice. Keep reveals at 30px travel, with no blur and no scale.

```css
.reveal { opacity: 0; transform: translateY(30px); transition: opacity 0.7s var(--ease-curtain), transform 0.7s var(--ease-curtain); }
.reveal.in { opacity: 1; transform: none; }
.reveal[data-delay="1"] { transition-delay: 0.08s; } .reveal[data-delay="2"] { transition-delay: 0.16s; } .reveal[data-delay="3"] { transition-delay: 0.24s; }
@media (prefers-reduced-motion: reduce) { .reveal { opacity: 1; transform: none; transition: none; } }
```

```tsx
'use client'
import { useEffect, useRef, useState, type ReactNode } from 'react'
export function Reveal({ children, delay = 0, className = '' }: { children: ReactNode; delay?: 0|1|2|3; className?: string }) {
  const ref = useRef<HTMLDivElement>(null); const [on, setOn] = useState(false)
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setOn(true); io.disconnect() } }, { threshold: 0.15 })
    if (ref.current) io.observe(ref.current); return () => io.disconnect()
  }, [])
  return <div ref={ref} data-delay={delay} className={`reveal ${on ? 'in' : ''} ${className}`}>{children}</div>
}
```

Stagger: 80ms steps within a group (eyebrow, then h2, then copy panel, then stats). Reveal each element once.

### Page curtain (route transition)

A full-viewport void panel with cyan hairlines at its leading and trailing edges. It covers from the bottom, the route swaps, then it reveals upward. Mount it once at the layout root. It is idle by default (`visibility: hidden`). `pageEnter` (2.5em rise plus fade) is applied to `main` (class `.page-enter`) after the swap.

```css
.page-curtain { position: fixed; inset: 0; z-index: 10000; pointer-events: none; visibility: hidden; transform: translate3d(0, 100%, 0);
  background: radial-gradient(100% 60% at 50% 0%, rgba(0,229,255,0.12) 0%, transparent 70%), var(--bg-void); }
.page-curtain::before, .page-curtain::after { content: ""; position: absolute; left: 0; right: 0; height: 1px;
  background: linear-gradient(90deg, transparent, rgba(0,229,255,0.85) 50%, transparent);
  box-shadow: rgba(0,229,255,0.3) 0 0 1.5em 0.15em; }
.page-curtain::before { top: 0; } .page-curtain::after { bottom: 0; }
.page-curtain--cover { visibility: visible; pointer-events: auto; animation: pageCurtainCover 0.56s var(--ease-curtain) forwards; }
.page-curtain--reveal { visibility: visible; animation: pageCurtainReveal 0.64s var(--ease-curtain) forwards; }
.page-enter { animation: pageEnter 0.6s var(--ease-curtain) both; }
@media (prefers-reduced-motion: reduce) { .page-curtain--cover, .page-curtain--reveal { animation: none; visibility: hidden; } .page-enter { animation: none; } }
```

Sequence: click link, add `--cover` (560ms), `router.push`, swap to `--reveal` (640ms), then remove classes. This is the View Transitions-style pattern implemented by hand.

### Hover vocabulary (exact)

| Target | Effect | Timing |
|---|---|---|
| `.btn` | bg to `--cyan-hover`, opacity 0.85 | 0.2s |
| `.btn-text` / `-hover` | slide up 100% and swap | 0.3s |
| `.btn-icon` / `-hover` | slide right 200% and swap | 0.3s |
| `.link-icon-box` | arrow exits up-right `translate3d(100%,-100%,0)`, hover arrow enters from down-left | 0.3s |
| `.nav-link` | `translateY(-1px)`, bg lift, underline scaleX 0.6 to 1 at opacity 0.35 | 0.2s |
| `.mobile-menu-link` | `translateY(-1px)`, bg `--glass-08`, inset top highlight | 0.2s |
| `.case-studies-card-img` | `scale(1.03)` | 0.4s |
| `.service-card-overlay` | opacity to 0, text to `--white` | 0.4s |
| `.inline-link` | opacity 0.6 | 0.2s |
| footer links | opacity 0.45-0.6 to 1 | 0.2s |
| `.footer-logo-img` | opacity 0.8 | 0.3s |

### Link-icon box (circular arrow button, used on cards)

```css
.link-icon-box { position: relative; display: flex; align-items: center; justify-content: center; overflow: hidden;
  width: 3em; height: 3em; border-radius: 100%; background-color: var(--cyan); color: var(--text-on-cyan); }
.link-icon-hover { position: absolute; width: 2.25em; transform: translate3d(-100%, 100%, 0); transform-style: preserve-3d; }
.link-icon-box:hover .link-icon-hover { transform: translateZ(0); transition: transform 0.3s; }
.link-icon-box:hover .link-icon { transform: translate3d(100%, -100%, 0); transition: transform 0.3s; }
```

### Draggable rail (case studies)

```tsx
'use client'
import { useRef } from 'react'
export function DragRail({ children }: { children: React.ReactNode }) {
  const el = useRef<HTMLDivElement>(null); const s = useRef({ down: false, x: 0, left: 0, moved: 0 })
  return (
    <div ref={el} className="case-studies-scroll-wrap"
      onPointerDown={e => { s.current = { down: true, x: e.clientX, left: el.current!.scrollLeft, moved: 0 } }}
      onPointerMove={e => { if (!s.current.down) return; const dx = e.clientX - s.current.x; s.current.moved = Math.abs(dx);
        if (s.current.moved > 4) el.current!.classList.add('is-dragging'); el.current!.scrollLeft = s.current.left - dx }}
      onPointerUp={() => { s.current.down = false; el.current!.classList.remove('is-dragging') }}
      onPointerLeave={() => { s.current.down = false; el.current!.classList.remove('is-dragging') }}>
      <div className="case-studies-track">{children}</div>
    </div>)
}
```

### Marquee offset measurement

```tsx
'use client'
import { useLayoutEffect, useRef } from 'react'
export function Marquee({ logos }: { logos: React.ReactNode[] }) {
  const track = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { const t = track.current!; t.style.setProperty('--marquee-offset', `-${t.scrollWidth / 2}px`) }, [])
  return <div className="marquee-wrap"><div ref={track} className="marquee-track">{logos}{logos}</div></div>
}
```

### Cursor-follow glow in process cards

```tsx
onMouseMove={e => { const r = e.currentTarget.getBoundingClientRect();
  glowRef.current!.style.background = `radial-gradient(500px at ${e.clientX - r.left}px ${e.clientY - r.top}px, rgba(0,229,255,0.08), transparent 80%)` }}
```

### Performance

Animate only `transform` and `opacity`. The exceptions are glow `box-shadow` and `background` swaps on CTA buttons (0.22s). `@property --featured-angle` drives the ring and costs only the paint of the 1px border. Use `backdrop-filter` sparingly (header, menu, glass cards). The source declares no `will-change` hints, so add them only to the curtain. Wrap every looping animation in `@media (prefers-reduced-motion: reduce)` and set it to `none`.

## 6. SPACING & LAYOUT SYSTEM

* **Unit:** `em` everywhere. Root is `min(1.25vw, 20px)`, which is 18px at 1440 and 16px at 991px and below.
* **Container:** `.common-wrap { width: 100%; max-width: 100%; padding-inline: 5em; position: relative; z-index: 10 }` (90px at 1440). Mobile is `20px`. There is no centered max-width, so content runs full-bleed with generous side gutters.
* **Section vertical rhythm (desktop, em):**

| Section | Top | Bottom |
|---|---|---|
| header | 0.85 | 0.85 |
| hero | 5 | 2.5 (min-height `100svh - 7.75em`) |
| marquee | 1.5 | 1.5 |
| about | 3.5 | 3.5 |
| case-studies | 5 | 4.75 |
| about-us | 6.25 | 6.25 |
| services | 5 | 0 (the card grid runs flush to the next band) |
| reviews / process | 5 | 5 |
| cta | 6 | 6 |
| footer | 6 | 3.5 |

* **Mobile (991px):** all section paddings collapse to `48px`. Hero is `48px` top and `32px` bottom, services is `0` bottom. At 767px, reviews drops to `32px` and cta rises to `64px`.
* **Gaps:** inline groups `0.35em` to `1em`. Card rails `1.5em`. Process grid `1.5em`. Privacy grids `1.25em`. Two-column splits `4em` (`24px` to `28px` on mobile). Vertical title stacks `1rem`. Footer clusters `2.5em` to `4.5em`.
* **Card padding:** glass cards `1.5em`. Stats card `0.5em 1.75em`. Menu panel `1.1em`. Menu row `1.02em 1.05em`. Service tile `5em` (24px on mobile). Pills `0.3em 0.8em` (tags) and `0.8em 1.05em` (nav).
* **Type measure:** h2 `width: 70%`. Lead `max-width: 71.4286%` (28rem inside the about-left column). CTA sub `28em`. Team text `38em`.
* **Grids:** 3-col services (`1fr 1fr 1fr`), 4-col process, `1fr minmax(18rem, 0.9fr)` about row, `minmax(0,1fr) 22em` team split, 2-col and 3-col privacy grids (to 1-col at 900px). Collapse order: 4-col to 2-col at 991px, then to 1-col at 767px. Splits go single-column at 991px.
* **Section background ladder (dark):** header (translucent void), hero (radial cyan over void), marquee (`--bg-marquee`), about (radial 20% 0% cyan over `--bg-void-top` to `--bg-void-bottom` linear), case-studies (`--bg-band-a`, `--bg-band-b`, `--bg-band-a` at 135deg), about-us (same as about), services (radial 85% 0% white 0.04 over `rgb(23,24,31)` to `rgb(18,20,26)`), reviews (as case-studies), cta (`--bg-void`), footer (`--bg-void-deep`).

```css
.leftclick-section { display: flex; flex-flow: column; align-items: center; justify-content: center; position: relative; width: 100%; }
.about-section { background: radial-gradient(circle at 20% 0%, rgba(0,229,255,0.08) 0, transparent 38%), linear-gradient(var(--bg-void-top), var(--bg-void-bottom)); }
.services-section { background: radial-gradient(circle at 85% 0%, rgba(255,255,255,0.04) 0, transparent 34%), linear-gradient(rgb(23,24,31), rgb(18,20,26)); }
.case-studies-section, .reviews-section { background: linear-gradient(135deg, var(--bg-band-a), var(--bg-band-b) 50%, var(--bg-band-a)); }
.reviews-section::before { content: ""; position: absolute; inset: 0; pointer-events: none;
  background: radial-gradient(circle at 15% 30%, var(--cyan-04) 0, transparent 50%), radial-gradient(circle at 85% 70%, rgba(0,136,204,0.03) 0, transparent 50%); }
```

## 7. AI TELLS — FORBIDDEN PATTERNS

### Visual & CSS
1. No purple, indigo, magenta or orange accents. The only accent is `--cyan`, with `--cyan-dark` and `--deep-blue` only as quiet glow tails.
2. No flat pure-black (`--black`) dark-mode page backgrounds. Use `--bg-void` and its gradient bands. `--bg-void-deep` is footer-only.
3. No opaque gray cards on void. Cards are translucent white (0.016-0.04 alpha) with a 1px hairline and blur(10px).
4. No small radii (2-8px) on buttons or tags. Controls are pills (`2em` or `999px`) and circles (`100%`).
5. No generic `box-shadow: 0 4px 6px rgba(0,0,0,.1)`. Use `--shadow-panel` for floating panels, `--shadow-soft` for process cards, and cyan glows for CTAs.
6. No gradient text fills, rainbow gradients, or glassmorphism with white-tinted borders above 0.14 alpha.
7. No heavy 2px+ colored borders. Hairlines are 1px, except the 2px cyan left rule on mobile team copy.

### Typography
8. No fonts other than DM Sans (Arial is fallback only). No Inter, Poppins, serif display faces, or monospace labels.
9. No bold (700+) headings. h1 and h2 are weight 400, h3 is 500. Weight 700 is limited to the tiny language button.
10. No positive or zero tracking on large headings. h1 `-0.03em`, h2 `-0.025em`. Small caps labels use wide tracking (0.1em to 0.3em) and are uppercase.
11. No px font sizes in desktop components. Use `em` so the fluid root scales. Px is allowed only inside the mobile overrides listed in Section 6.
12. No `<em>` as a plain italic. It means "cyan italic accent word" in dark mode.

### Layout & Spacing
13. No centered max-width 1200px container. Use full-width bands with `padding-inline: 5em`.
14. No centered, badge-topped hero with a mockup. The hero is left-aligned, bottom-anchored, and image-free.
15. No three identical icon-in-circle feature cards. Services are full-bleed image tiles and process steps are numbered glass cards.
16. No tight section padding (below 3.5em desktop). Do not add border boxes around whole sections.
17. No sticky or floating transparent header that sticks on scroll. The header is a normal-flow band with a pill capsule nav.

### Content & Data
18. No English filler, "Lorem ipsum", "John Doe", "Acme", or `99.99%` stats. Copy is Romanian with diacritics, plain, and period-terminated.
19. No emojis and no exclamation-heavy marketing copy ("Revolutionary!"). The voice is calm and results-first ("Nu vindem ore. Vindem rezultate.").

### External Resources
20. No stock-photo hero. Imagery is real project screenshots at 4:3 (cases) and square tiles (services). Placeholders must be neutral dark images, not colorful gradients, and carry `filter: brightness(0.9)` in dark mode.
21. No component libraries with default styling (shadcn, MUI, Bootstrap) unless every token, radius, and state is overridden to match Sections 2 and 4. Do not add animation libraries (GSAP, AOS, Lenis) since the system is CSS-only.

## 8. THE CREATIVE ARSENAL (Site-Specific Techniques)

* **Hero pattern:** left-aligned giant 90px light-weight headline, bottom-anchored in a `100svh` minus header band. It sits over a cyan radial from the top and the 80px vertical hairline grid (`.hero-grid`). The cyan italic phrase carries the emotional emphasis. One pill CTA sits underneath.
* **Navigation:** a flow-position header with a translucent blurred void background. A glass pill capsule holds the links, plus a second capsule `.header-utility` for login and language (separated by a 1px `.header-utility-sep`). The primary CTA is cyan. On mobile it becomes a hamburger that opens a frosted full-screen overlay with a floating 30px-radius panel and numbered rows (01 to 05).
* **Text-swap button:** two stacked copies of the label (one absolute, offset 100%) slide in a clipped wrapper. The arrow disc does the same horizontally. This is the signature micro-interaction, so reuse it on every primary CTA.
* **Conic border ring (featured card):** `@property --featured-angle` animated 0 to 360deg inside a masked 1px border (`mask ... content-box exclude`). A diagonal sheen passes every 5s. A cyan dot follows the title. Reserve it for one featured item per rail.
* **Gradient-border technique:** `inset:0; padding:1px; border-radius:inherit; mask: linear-gradient(#fff 0 0) content-box exclude, linear-gradient(#fff 0 0)`. Put any gradient in `background`. This is the border-only paint trick.
* **Cursor-following spotlight:** `radial-gradient(500px at Xpx Ypx, rgba(0,229,255,0.08), transparent 80%)` inside glass cards, updated on mousemove.
* **Ghost numerals:** `font-weight: 900`, `clamp(3.5rem, 15vw, 5rem)`, `--cyan` at `opacity: 0.08`, offset `translate(10px, -10px)`, `user-select: none`. They sit in the top-right of process cards.
* **Marquee with edge mask:** 25s linear, `mask-image` fades both ends, a small uppercase label on the left (`0.55em`, 0.35 to 0.55 alpha). Dark mode shows logos un-inverted (`filter: none`), light mode inverts them.
* **Draggable rail:** a horizontally scrolling track with `cursor: grab`, hidden scrollbar, `overscroll-behavior-x: contain`, and an 8% edge mask. Card pointer events are disabled while dragging.
* **Background treatments:** layered radial cyan glows (0.04-0.22 alpha) at the top edge of every dark band. A 135deg three-stop navy linear on alternate bands. The 80px grid lines on hero and coming-soon. There is no noise or grain.
* **Cyan hairline dividers:** `linear-gradient(90deg, transparent, var(--cyan-55), transparent)` at 1px by 3em (`.cta-divider`), and a vertical fade under the header.
* **Page curtain:** a cyan-edged void panel wipes the screen on navigation (Section 5).
* **Coming-soon / grid page:** `min-height: 100svh`, a flex column with `space-between`, and the 80px vertical grid as backdrop. Title is `3.25em` on mobile.

## 9. THE COMPONENT ARCHITECTURE PARADIGM

* **Card archetypes (nested-frame system):**
  1. **Floating glass panel** (menu): `--radius-panel` 30px, `--shadow-panel`, blur(26px) backdrop. Contains rows of 20px radius.
  2. **Glass card** (process, privacy, stats): 1em to 1.25em radius, `--glass-016` to `--glass-04` fill, hairline border, blur(10px). Motion is hover glow only.
  3. **Media card** (case study): no container chrome. A 0.75em-radius thumbnail, then a text block, then pill tags. The image zooms on hover. The featured variant adds the conic ring.
  4. **Tile card** (service): square, edge-to-edge image with a scrim, text centered, hover reveals the photo.
  5. **Stat card**: 1em radius, `--glass-03`, stacked rows with a `--cyan` 2.6em value and a muted label.
* **Nesting rule:** an outer pill capsule (nav, utility) holds inner pill links. An outer panel (30px) holds inner rows (20px). An outer thumb (0.75em) holds an image (0.75em) and a category pill. Inner radius is always less than or equal to the outer radius. Never mix square inside round.
* **Grid and bento rules:** this is not a bento. Use strict equal-column grids (3 for services, 4 for process, 2 for splits). The only asymmetric splits are the fixed `22em` stats column and the `0.9fr` media column. Gaps are consistent within a grid.
* **Perpetual micro-interactions:** marquee (25s), featured ring (5s linear), featured sheen (5s ease-in-out, idle for the first 55%). Nothing else loops, and everything honors reduced motion.
* **Component isolation:** each leaf is a client component only if it needs state or observers (Reveal, DragRail, Marquee, MobileMenu, PageCurtain, GlowCard). Sections, headings, and static cards stay as server components. Keep `backdrop-filter` layers few and non-overlapping.
* **Data display:** large single-metric rows (`2.6em` cyan value, `0.95em` muted label), numbered steps (01 to 04) in cyan discs, tag clouds in cyan-tinted pills, and uppercase spaced-caps footer metadata. There are no tables or charts. Use `font-variant-numeric: tabular-nums` for phone numbers.
* **Class naming:** kebab-case with semantic block prefixes (`case-studies-card-*`, `service-card-*`, `footer-*`, `mobile-menu-*`), `--modifier` for variants (`--featured`, `--accent`), and `is-*` state classes (`is-dragging`, `.open`, `.active`). The mode is a single class on body (`dark-mode`). Mirror this when adding components.

## 10. FINAL PRE-FLIGHT CHECK

- [ ] Palette: page `--bg-void` (#0D0F16), footer `--bg-void-deep`, accent `--cyan` (#00E5FF), text `--text-primary` (rgb 240,240,242). No other hue is used for fills.
- [ ] Fonts: DM Sans only (300/400/500/600, italic 400), Arial fallback. Loaded with `display=swap`.
- [ ] Root font-size is `min(1.25vw, 20px)` and `16px` at 991px and below. Component sizes use `em`.
- [ ] Container is full-width with `padding-inline: 5em` (20px on mobile). No centered max-width.
- [ ] Headings: h1 5em / -0.03em / lh 100% / w400. h2 3em / -0.025em / w400. h3 1.75em / w500. Emphasis words are `<em>` in cyan italic.
- [ ] Primary button is a cyan pill with a 2.25em void disc and an arrow, padding `0.2em 0.25em 0.2em 1em`. Hover performs the 0.3s text and icon slide-swap and shifts the background to `--cyan-hover`.
- [ ] Cards: glass fill (`--glass-016`/`--glass-04`), 1px hairline, radius 1em to 1.25em, blur(10px). Menu panel is 30px with `--shadow-panel`. Media thumbs are 0.75em.
- [ ] Nav is a pill capsule (`--glass-04`, border `--cyan-12`, 999px) with 0.2s hover (`translateY(-1px)` plus underline scaleX).
- [ ] Section bands alternate across the dark ladder with cyan top-edge radial glows. The footer is the deepest tone.
- [ ] Hover and transition timings are 0.2s (links and nav), 0.3s (swaps), 0.4s (image and overlay), 0.22s (outline CTA glow).
- [ ] Reveals use 30px fade-up, fire once via IntersectionObserver, and are staggered by 80ms. No blur, scale, or bounce.
- [ ] Every keyframe referenced (`marqueeScroll`, `featuredRing`, `featuredSheen`, `pageCurtainCover`, `pageCurtainReveal`, `pageEnter`) is defined and wrapped in reduced-motion overrides.
- [ ] Mobile: at 991px the nav hides in favor of the hamburger, 4-col process becomes 2-col, splits go single-column, and section padding becomes 48px. At 767px process is 1-col, CTA is full-width, and team copy gets a 2px cyan left rule.
- [ ] Footer uses uppercase spaced-caps (0.2em to 0.3em tracking) at 0.45-0.6 opacity, rising to 1 on hover.
- [ ] Copy is Romanian with diacritics, short and declarative. No emojis, no animation libraries, no forbidden patterns from Section 7.