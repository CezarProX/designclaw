# DesignClaw — CLAUDE.md

## What This Is

**DesignClaw** reverse-engineers a website's design DNA and generates a production-ready `SKILL.md` that teaches an AI how to build in that exact visual style.

User pastes a URL → app crawls it → extracts CSS + DOM + screenshots → AI analyzes everything → streams a structured `SKILL.md`.

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 19 + Vite + TypeScript |
| Styling | Tailwind CSS v4 |
| State | Zustand (extractionStore, historyStore) |
| Backend | Node.js + Hono |
| Crawling | Puppeteer (headless Chrome) |
| AI | Anthropic Claude API (Sonnet/Opus) |
| Markdown | react-markdown + remark-gfm |
| Editor | CodeMirror 6 |
| Database | Supabase (extraction history, screenshots) |
| Deployment | Vercel (frontend) + Railway/Fly.io (backend) |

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

### Step 1: Screenshots (`crawler.ts`)
Puppeteer navigates the URL and captures full-page screenshots at 3 viewports:
- Desktop: 1440x900
- Tablet: 768x1024
- Mobile: 375x812

Also extracts the DOM for downstream extractors.

### Step 2: Source CSS (`sourceExtractor.ts` → `cssFilter.ts`)
- Reads inline `<style>` tags + linked same-origin stylesheets via `sheet.cssRules`
- Cross-origin stylesheets fetched server-side
- `cssFilter.ts` strips noise, keeping only design-relevant rules:
  - `:root` CSS variables
  - `@keyframes` animation definitions
  - `@font-face` declarations
  - Component-like selectors (cards, buttons, nav)
- Capped at ~30K chars to fit AI context alongside screenshots

### Step 3: Computed Styles (`computedExtractor.ts`)
Runs inside Puppeteer's `page.evaluate()` — extracts browser-resolved values via `getComputedStyle()`:

**Colors** — backgrounds, text colors, borders, accents, gradients from all visible elements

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

The system prompt instructs Claude to produce a **10-section SKILL.md** (600-1000 lines):
1. Active Baseline Configuration (3 dials: DESIGN_VARIANCE, MOTION_INTENSITY, VISUAL_DENSITY)
2. Default Architecture & Conventions
3. Design Engineering Directives
4. Creative Proactivity
5. Motion & Animation Engine
6. Component Library (buttons, cards, nav, inputs — with exact CSS)
7. Typography System
8. Color System
9. Spacing & Layout System
10. Implementation Rules

The AI is told to trust computed data over screenshot interpretation for component values, and to reproduce exact CSS (gradients, keyframes, variables) rather than approximating.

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

```env
# Anthropic (Claude) API
ANTHROPIC_API_KEY=sk-ant-your_key_here
# Optional: override to use an Anthropic-compatible proxy (defaults to api.anthropic.com)
# ANTHROPIC_BASE_URL=https://api.anthropic.com/v1
ANTHROPIC_MODEL=claude-sonnet-4-6
ANTHROPIC_MODEL_OPUS=claude-opus-4-8

# Server
PORT=3001
NODE_ENV=production
```

See `.env.example` for the full list (including Supabase variables).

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
│   │   └── historyStore.ts          # Zustand: history + pagination
│   ├── types/extraction.ts          # Shared type definitions
│   └── lib/
│       ├── sse.ts                   # SSE stream reader
│       ├── supabase.ts              # Supabase client
│       └── download.ts              # File download utility
├── server/                      # Node.js + Hono backend
│   ├── index.ts                     # Hono app + routes
│   ├── types.ts                     # Server-side type definitions
│   ├── routes/
│   │   ├── extract.ts               # POST /api/extract — starts pipeline
│   │   ├── history.ts               # GET /api/history — list/get extractions
│   │   ├── regenerate.ts            # POST /api/regenerate — re-run single section
│   │   └── narrative.ts             # POST /api/narrative — alternative format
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
│       ├── cssFilter.ts             # CSS noise filtering
│       └── supabase.ts              # Supabase server client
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

- The backend **must run on a server with Chrome installed** (Puppeteer) — use Railway or Fly.io, not Vercel serverless
- The AI client targets the official Anthropic API by default; set `ANTHROPIC_BASE_URL` to route through any Anthropic-compatible proxy
- SSE streaming: backend streams `text/event-stream` with step progress + AI generation chunks
- Source CSS filtering is critical — raw CSS from modern sites can be 500KB+; filter to design-relevant rules
- Button extraction uses two-pass detection: explicit selectors first, then heuristic link detection
- Hover states are extracted by walking `document.styleSheets` and matching `:hover` CSS rules
- Component preview loads fonts dynamically via FontFace API + Google Fonts fallback
- Pattern detector checks `backgroundImage` (not just `background`) for gradient detection
