# DesignClaw — CLAUDE.md

## What This Is

**DesignClaw** reverse-engineers a website's design DNA and generates a production-ready `SKILL.md` that teaches an AI how to build in that exact visual style.

User pastes a URL → app crawls it → extracts CSS + DOM + screenshots → AI analyzes everything → streams a structured `SKILL.md`.

It is a **local tool**: each user runs it on their own computer. No accounts, no database. The AI runs on the user's own Claude account (local Claude Code CLI) or their own API key, chosen in Settings → AI connection.

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18 + Vite + TypeScript |
| Styling | Tailwind CSS v3 |
| State | Zustand (extractionStore, historyStore, connectionStore) |
| Backend | Node.js + Hono |
| Crawling | Puppeteer (headless Chrome) |
| AI | User's Claude account via `claude` CLI, or Anthropic API (Sonnet/Opus) |
| Markdown | react-markdown + remark-gfm |
| Editor | Monaco |
| Storage | Local files in `~/.designclaw` (history, screenshots, settings) |
| Runtime | Local only: backend on 127.0.0.1:3001, Vite on localhost:8080 |

---

## Architecture

```
Frontend (React + Vite)
  InputPage → ExtractPage (SSE stream) → Done (two-panel layout)
       │                                        │
       │ POST /api/extract                      │ GET /api/history/:id
       │ SSE (real-time progress)               │
       ▼                                        ▼
Backend (Node.js + Hono)                  HistoryDetailPage
  Extraction Pipeline (5 steps):
    1. crawler.ts        → Puppeteer screenshots (desktop/tablet/mobile) + DOM
    2. sourceExtractor   → Raw CSS from <style> + linked stylesheets
    3. computedExtractor → getComputedStyle on buttons, cards, inputs, nav, typography
    4. htmlExtractor     → DOM skeleton, class naming patterns, section outline
    5. patternDetector   → Heuristic classification of design patterns
       │
       ▼
  skillGenerator.ts → Anthropic Claude API (streaming SSE)
    Sends: screenshots (base64) + filtered CSS + computed data JSON + HTML skeleton
    Receives: streamed SKILL.md (600-1000 lines)
```

---

## Extraction Pipeline — What Gets Captured

### Step 1: Screenshots (`crawler.ts` → `crawlSite`)
Puppeteer loads the URL **once**. After the hero capture and a full scroll, the extractors run on the live page (`crawlSite(url, analyze)`), and only then are elements forced visible for the full-page screenshots at 3 viewports — forcing visibility opens menus and fast-forwards GSAP, so nothing is extracted after it:
- Desktop: 1440x900 (plus a pristine hero capture before scrolling)
- Tablet: 768x1024
- Mobile: 390x844

For the AI it also captures JPEG crops of the real sections described by the blueprints (see Section blueprints below; falls back to up to 4 evenly spaced 1440x1800 bands) and the top of the mobile page — the vision model downsizes anything over ~1568px on the long edge, so a 1440x10000 full-page PNG would arrive ~225px wide. Every stylesheet response is recorded (cross-origin CDNs included), and every subresource host is SSRF-checked.

### Step 2: Source CSS (`sourceExtractor.collectStylesheets` → `cssRules.ts`)
- Each stylesheet once: readable sheets from the CSSOM, cross-origin sheets from the captured network responses (server fetch only as fallback)
- Cross-origin bodies are also registered in the page as non-applied constructable sheets (`window.__dcExtraSheets`) so the computed pass can read their `:hover`/`:focus`/`@keyframes`/`@font-face` rules
- `cssRules.ts` parses real rules (minified CSS included) and spends a ~60K-char budget in priority order: design tokens (`--*`), `@font-face` (data URIs stripped), `@keyframes` (referenced first), then rules whose classes exist in the DOM (state pseudo-classes weighted up). Unused classes are dropped.

### Step 3: Computed Styles (`computedExtractor.ts`)
Runs inside Puppeteer's `page.evaluate()` — extracts browser-resolved values via `getComputedStyle()`:

**Colors** — backgrounds, text colors, borders, accents, gradients from visible elements, ordered by visible coverage. `backgrounds[0]` is the page background; accents are saturated colours ranked by coverage

**Typography** — font families, font sources (@font-face URLs), type scale per element:
- For each h1-h6, p, span, a, li, blockquote: fontSize, fontWeight, fontFamily, lineHeight, letterSpacing, color, sampleText

**Spacing** — container max-width, section padding, section gaps, card padding

**Radii** — unique border-radius values, card/button/input radius

**Shadows** — unique box-shadow values, card/button/elevated shadow

**Buttons** (two-pass detection):
1. Explicit selectors: `button`, `a[class*="btn"]`, `[role="button"]`, `a[class*="cta"]`
2. Heuristic pass: `<a>` tags styled as buttons (has padding + bg/border/radius + flex/inline-flex)
- Per button: `background`, `color`, `borderRadius`, `padding`, `fontSize`, `fontWeight`, `fontFamily`, `letterSpacing`, `transition`, `border`, `boxShadow`, `backgroundImage` (gradients), `display`, `variant` (solid/outlined/ghost/gradient), `textContent`, `hasIcon`, `hoverStyles`
- Hover/active states extracted by walking `document.styleSheets` and matching `:hover` rules

**Cards** — background, borderRadius, boxShadow, padding, border, inner card nesting

**Inputs** — background, border, borderRadius, padding, focus states (from stylesheet rules)

**Navigation** — background, position (sticky/fixed), height

**Badges** — background, color, borderRadius, padding, fontSize

**Animations** — transitions, @keyframes, entrance patterns, scroll behavior, JS library detection (GSAP, Locomotive, AOS, Barba), hover effects, will-change hints, smooth scroll, custom cursor, text animations, page transitions, scroll snap, scroll timeline

**Layout** — grid patterns, hero layout, sticky/floating elements, section count, carousel detection

### Section blueprints (`sectionExtractor.ts` → `utils/blueprint.ts`)
- In-page: finds the page's full-width bands and returns a raw box tree per band (geometry, text sizes, surfaces)
- In Node (pure, tested): collapses wrappers, folds busy small-text panels into "product-UI mockup", groups repeated siblings, and renders a short proportion-based layout description per section
- Hero + up to 5 structurally different sections are kept in `extracted_data.composition.sections`; each has a matching screenshot crop. They feed Section 9 of the SKILL.md

### Step 4: HTML Structure (`htmlExtractor.ts`)
- DOM skeleton (simplified HTML tree, max depth/breadth)
- Section outline with heading hierarchy
- CSS class naming conventions (grouped by pattern: BEM, utility, module hash)
- Inline style patterns (gradient borders, clip-paths, custom properties)
- Data attributes (animation library configs like `data-aos`, `data-scroll`)
- Semantic landmarks
- SVG inventory

### Step 5: Pattern Detection (`patternDetector.ts`)
Classifies the design into archetypes using heuristics on extracted data:

```
cardSystem:        gradient-border-wrapper | shadow-float | border-card | flat-surface | nested-frame
buttonStyle:       metallic-pill | gradient-shift | solid-pill | ghost | outlined
colorStrategy:     monochrome-plus-accent | dual-accent | gradient-heavy | muted-palette
typographyStrategy: single-family | display-plus-body | mono-accent
motionStrategy:    blur-entrance | fade-only | slide-up | no-entrance | scroll-triggered
spacingStrategy:   generous-luxury | standard-saas | dense-dashboard
modeDetected:      void | canvas | other
```

---

## What the AI Analyzes

The AI (Claude) receives all 7 data sources in a single prompt:

1. **Screenshot** (base64 image) — visual feel, mood, density, asymmetry, color harmony
2. **Source CSS** — exact `:root` variables, gradient syntax, keyframe definitions, authored selectors
3. **Computed Data** (JSON) — browser-resolved colors, fonts, spacing, shadows, component measurements with exact px/hex values
4. **HTML Skeleton** — DOM hierarchy, class naming conventions, semantic structure, nesting depth
5. **Inline Styles** — gradient borders, clip-paths, custom properties used in markup
6. **Data Attributes** — animation library configuration (AOS, GSAP, Locomotive)
7. **Pattern Classification** — pre-computed archetypes for calibrating the output dials

The system prompt (`server/prompts/system.ts`) instructs Claude to produce a **10-section SKILL.md** (600-1000 lines):
1. Active Baseline Configuration (3 dials: DESIGN_VARIANCE, MOTION_INTENSITY, VISUAL_DENSITY)
2. Default Architecture & Conventions
3. Design Engineering Directives
4. Component Recipes (copy-paste ready)
5. Animation & Motion System
6. Spacing & Layout System
7. AI Tells — Forbidden Patterns
8. The Creative Arsenal
9. Section Blueprints (Composition System) — how the site builds sections, and rules for composing ones it doesn't have
10. Final Pre-Flight Check

Images are built by `server/prompts/visualReferences.ts` (each label directly above its image). The Opus mode runs passes 1-3 in parallel plus a review pass; review fixes come back as exact find/replace edits and are applied by `server/services/reviewMerge.ts` only when the searched text occurs exactly once. Tests: `npm test`.

The AI is told to trust computed data over screenshot interpretation for component values, and to reproduce exact CSS (gradients, keyframes, variables) rather than approximating.

---

## Design kit (the output)

A new extraction produces a **design kit**, not one long SKILL.md: `SKILL.md` (short guide) + `kit.css` (the design system as working CSS) + `components.html` (gallery) + `sections/<name>.html` (templates with `{{slots}}`). It carries the style only, never the site's copy, logo or imagery, so an AI builds a NEW site in that style.

- `server/services/kitGenerator.ts` → `generateKit` makes two calls (stylesheet + gallery, then sections + guide written against that stylesheet). Fast uses the fast model for both, Detailed the strongest. Prompts: `server/prompts/kit.ts`.
- `server/utils/kitFiles.ts` parses the model's `=== FILE: path ===` output. File names come from the model, so only `SKILL.md`, `kit.css`, `components.html` and `sections/[a-z0-9-]+.html` are accepted, and every `.html` file has scripts and handlers stripped before it is stored. Don't widen that.
- Stored as `kit` in `data.json` (`{ files, componentsPreview }`); `skill_md` holds the kit's SKILL.md. Extractions made before kits have `kit: null` and show their old SKILL.md.
- The zip is built in the browser (`src/lib/download.ts`, fflate).
- `multiPassGeneration` / the 10-section `SYSTEM_PROMPT` in `skillGenerator.ts` are no longer used by new extractions (still used by regenerate/narrative routes, which the UI no longer calls).

## Proof page ("A new site, built from this kit")

`POST /api/sample/:id` has the fast model build a landing page for an unrelated product from the kit alone (`generateKitPage`), runs `server/utils/slopLint.ts` on it and has the model repair what it finds (two rounds), then stores it as `sample_html`. Built once on request, loaded from storage afterwards. Both it and `componentsPreview` are model-written HTML from an untrusted site: `utils/sampleHtml.ts` strips scripts/handlers and pins a CSP, `kit.css` is inlined, and they are only rendered via `srcDoc` in an iframe with an empty `sandbox` (`src/components/PreviewFrame.tsx`). Don't loosen any of that.

## Result page

One layout for live and saved results: `ExtractPage` redirects to `/history/:id` when a run completes. `HistoryDetailPage` has two zones (styles in `src/styles/result.css`, classes `rs-*`):
- Main, with tabs. **Overview** = `Showcase`: captured site + tagline, then Components (`ComponentPreview`: the site's real headline text, real buttons with hover, a real surface and tag, drawn from measured styles, never placeholders), Colours (name, hex, what it is for, click to copy), Typography, Spacing and shape, Motion (`MotionSection`: the site's real durations and curves as moving dots, its hover rules, its entrance), Rules, and the proof page on request. **Files** = `KitFiles`: explorer + editor. It also lists `exports/tokens.css` and `exports/tailwind.css`, generated in the browser from the kit's `:root` variables (`src/lib/tokens.ts`, tested) and included in the zip.
- Right rail = `KitRail`: Download .zip, the three steps with the prompt to paste, and what is inside. `components.html` is in the zip but is not embedded in the page.

---

## Frontend Component Preview

When extraction completes, the left panel shows a live component preview:

**Font Loading** — `ComponentPreview` collects ALL unique font families from typography scale entries, button fontFamily, and global fontFamilies. Loads them via:
1. `FontFace` API for raw woff2 URLs from `fontSources`
2. Google Fonts API as fallback for named families

**Button Preview** — Renders the actual button using extracted computed styles (background, backgroundImage for gradients, boxShadow, fontFamily, letterSpacing, transition). Supports live hover state preview from extracted `hoverStyles`.

**Hero Heading** — Uses exact fontSize, fontWeight, fontFamily, lineHeight, letterSpacing from the type scale entry.

---

## Environment Variables

Nothing is required. Settings saved in the app (`~/.designclaw/settings.json`, mode 600) win over env.

```env
# AI_PROVIDER=claude-code        # or api. Unset → api if a key exists, else claude-code
# ANTHROPIC_API_KEY=sk-ant-...   # can also be pasted in the app
# ANTHROPIC_BASE_URL=https://api.anthropic.com/v1
# ANTHROPIC_MODEL=claude-sonnet-4-6       # claude-code default: sonnet
# ANTHROPIC_MODEL_OPUS=claude-opus-4-8    # claude-code default: opus
# CLAUDE_CODE_BIN=claude
# DESIGNCLAW_DATA_DIR=~/.designclaw
PORT=3001
```

See `.env.example`.

---

## Project Structure

```
designclaw/
├── src/                         # React frontend
│   ├── pages/
│   │   ├── InputPage.tsx            # URL input + model selector
│   │   ├── ExtractPage.tsx          # Progress stream + done layout
│   │   ├── HistoryPage.tsx          # Extraction history grid
│   │   └── HistoryDetailPage.tsx    # View past extraction
│   ├── components/
│   │   ├── ProgressSteps.tsx        # 5-step extraction progress
│   │   ├── TypingMessage.tsx        # Rotating fun messages during generation
│   │   ├── ComponentPreview.tsx     # Live button/card/heading preview with font loading
│   │   ├── ColorPalette.tsx         # Extracted color swatches
│   │   ├── TypeScale.tsx            # Typography scale display
│   │   ├── SpacingShape.tsx         # Spacing visualization
│   │   ├── DesignGuidelines.tsx     # Pattern badges + guidelines
│   │   ├── OutputTabs.tsx           # Markdown preview + code editor tabs
│   │   ├── MarkdownEditor.tsx       # CodeMirror 6 editor
│   │   ├── ExtractionCard.tsx       # History grid card
│   │   └── RecentExtractions.tsx    # Homepage recent extractions
│   ├── stores/
│   │   ├── extractionStore.ts       # Zustand: extraction state + SSE
│   │   ├── historyStore.ts          # Zustand: history + pagination
│   │   └── connectionStore.ts       # Zustand: AI connection status (Claude account / API key)
│   ├── types/extraction.ts          # Shared type definitions
│   └── lib/
│       ├── sse.ts                   # SSE stream reader
│       ├── api.ts                   # fetch wrapper (always JSON)
│       └── download.ts              # File download utility
├── server/                      # Node.js + Hono backend
│   ├── index.ts                     # Hono app + routes (binds 127.0.0.1)
│   ├── middleware/localOnly.ts      # Host + Origin + JSON guard (no auth, so this is the boundary)
│   ├── types.ts                     # Server-side type definitions
│   ├── routes/
│   │   ├── extract.ts               # POST /api/extract — starts pipeline
│   │   ├── history.ts               # GET /api/history — list/get extractions
│   │   ├── regenerate.ts            # POST /api/regenerate — re-run single section
│   │   ├── narrative.ts             # POST /api/narrative — alternative format
│   │   └── settings.ts              # GET/PUT /api/settings, POST /api/settings/claude-login
│   ├── services/
│   │   ├── crawler.ts               # Puppeteer: screenshots + DOM access
│   │   ├── sourceExtractor.ts       # Raw CSS from stylesheets
│   │   ├── computedExtractor.ts     # getComputedStyle on all components
│   │   ├── htmlExtractor.ts         # DOM skeleton + class patterns
│   │   ├── patternDetector.ts       # Design pattern classification
│   │   ├── skillGenerator.ts        # Anthropic streaming + SSE relay
│   │   ├── jobRunner.ts             # Extraction job orchestration
│   │   └── fontCapture.ts           # Font URL extraction
│   ├── prompts/
│   │   ├── system.ts                # System prompt (10-section format)
│   │   ├── userPromptBuilder.ts     # Assembles all data into user prompt
│   │   └── narrative.ts             # Alternative narrative format prompt
│   └── utils/
│       ├── anthropic.ts             # Anthropic API client
│       ├── claudeCode.ts            # Local Claude Code CLI backend + auth status/login
│       ├── settings.ts              # Provider + API key (settings.json > env)
│       ├── localStore.ts            # File-based extraction store (replaces Supabase)
│       ├── dataDir.ts               # Data folder + atomic writes
│       └── cssFilter.ts             # CSS noise filtering
└── .claude/
    └── CLAUDE.md                    # This file
```

---

## UI Design System

**Typography**: `text-sm tracking-tight` as base. Font weight varies by context:
- `font-semibold` — page headings
- `font-medium` — card titles, labels, important metadata
- `font-normal` — body text, descriptions, secondary metadata

**Header**: Floating island style (`rounded-2xl border border-gray-200/50 bg-white/80 backdrop-blur-sm`). Domain is the only bold element, everything else is quiet. "Design Claw BETA" on the right.

**Transitions**: Done state uses blur-to-clear reveal (`panel-reveal`) with staggered section cascade (`done-reveal-children`). Right panel slides in from the right with delay.

---

## Development Notes

- Local tool, no auth: `localOnly` middleware (Host must be localhost, writes need an allowed Origin + JSON) and the 127.0.0.1 bind are the only security boundary. Don't add routes that bypass them, and don't host it publicly without adding auth back
- Extractions live in `~/.designclaw/extractions/<uuid>/` (`record.json` summary, `data.json` heavy fields, `regenerations.json`, `<viewport>.png`); ids are UUID-validated before any path join
- The AI client targets the official Anthropic API by default; set `ANTHROPIC_BASE_URL` to route through any Anthropic-compatible proxy
- Provider `claude-code` routes every generation call through `server/utils/claudeCode.ts`, which spawns the local `claude -p` (stream-json, no tools, no settings, API key stripped from env) so it runs on the user's Claude account
- SSE streaming: backend streams `text/event-stream` with step progress + AI generation chunks
- Source CSS filtering is critical — raw CSS from modern sites can be 500KB+; filter to design-relevant rules
- Button extraction uses two-pass detection: explicit selectors first, then heuristic link detection
- Hover states are extracted by walking `document.styleSheets` and matching `:hover` CSS rules
- Component preview loads fonts dynamically via FontFace API + Google Fonts fallback
- Pattern detector checks `backgroundImage` (not just `background`) for gradient detection
