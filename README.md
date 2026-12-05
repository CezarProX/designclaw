<div align="center">

<img src="docs/logo.svg" alt="DesignClaw logo" width="96" height="96">

# DesignClaw

**Point it at a website. Get back a `SKILL.md` that teaches your AI to build in that style.**

DesignClaw opens the site in a real browser, measures its colors, type, spacing, components and motion,
and has Claude turn the numbers into a design brief your coding agent can follow.

[![License: MIT](https://img.shields.io/badge/license-MIT-2ea44f?style=for-the-badge)](LICENSE)
[![Claude API](https://img.shields.io/badge/Claude-API-D97757?style=for-the-badge&logo=anthropic&logoColor=white)](https://docs.anthropic.com/)
[![Puppeteer](https://img.shields.io/badge/Puppeteer-headless%20Chrome-40B5A4?style=for-the-badge&logo=puppeteer&logoColor=white)](https://pptr.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-React%20%2B%20Hono-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](#tech-stack)

<img src="docs/media/home.png" alt="DesignClaw home screen: paste a URL and press Extract" width="900">

[See it run](#from-url-to-skillmd) · [How it works](#how-it-works) · [Example output](#what-the-output-looks-like) · [Quick start](#quick-start) · [Deploy](#deployment)

</div>

## Why it exists

Ask an AI to "make it look like Linear" and you get something vaguely dark with a purple gradient.
The model has no reference, only a mood. A screenshot helps a little, but it still has to guess the
hex codes, the font, the radius on the buttons and how things move.

DesignClaw skips the guessing. It reads the values the browser actually renders, pulls the authored
CSS (variables, keyframes, gradients), maps the page structure, and hands all of it to Claude together
with screenshots. What comes back is a file you drop into Claude Code, Cursor or any agent that reads
skills, and the next page it builds uses the same tokens, components and motion as the original.

## From URL to SKILL.md

Paste a link, press Extract, and watch it work. Here DesignClaw is reading cezvision.com: it captures
the site, measures it, and Claude writes the skill file while you wait.

<p align="center">
  <img src="docs/media/demo.gif" alt="DesignClaw run on cezvision.com: the URL is entered, five extraction steps complete, the SKILL.md streams in, then the results view opens" width="900">
</p>

When it finishes you get the captured site and the measured design system on the left, and the
`SKILL.md` on the right, ready to copy or download.

<p align="center">
  <img src="docs/media/result.png" alt="DesignClaw results view: captured site, palette and summary on the left, the generated SKILL.md on the right with Copy and download buttons" width="900">
</p>

## What you get

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/media/results.gif" alt="Scrolling the results panel: color palette, type scale, fonts, spacing" width="100%">
      <h3>The real numbers</h3>
      Palette, type scale, spacing, radii and shadows come from <code>getComputedStyle</code>, not from
      eyeballing a screenshot. The type scale renders in the site's own fonts.
    </td>
    <td width="50%" valign="top">
      <img src="docs/media/stream.gif" alt="SKILL.md streaming in with CSS recipes and rules" width="100%">
      <h3>A file your agent can follow</h3>
      Ten sections, streamed live: tokens, copy-paste component recipes, motion, layout rules and a list
      of things the AI must not do with this style.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/media/palette.png" alt="Named brand, accent and neutral colors with hex values" width="100%">
      <h3>Colors with a job</h3>
      Every color is sorted into brand, accent or neutral, named, and tied to where the site uses it.
      Hex values are the extracted ones, never invented.
    </td>
    <td width="50%" valign="top">
      <img src="docs/media/type.png" alt="Type scale rendered in DM Sans with size, weight and line height for each level" width="100%">
      <h3>Type scale in the real font</h3>
      Each level with its size, weight and line height. Fonts are loaded from the site itself, with Google
      Fonts as a fallback, so what you see is what the site uses.
    </td>
  </tr>
</table>

<div align="center">
  <img src="docs/media/history.png" alt="History page with three past extractions" width="820">
  <h3>Every run is saved</h3>
  <p>Screenshots at three sizes, the extracted data and the generated files stay in your history,<br>ready to copy or download again.</p>
</div>

Also inside: a second output format (`DESIGN.md`, a narrative design-system write-up) one click away,
a **Fast** mode (single pass) and a **Pro** mode (multi-pass, deeper analysis), and a small admin dashboard.

## What the output looks like

Here is a slice of the `SKILL.md` DesignClaw wrote for [cezvision.com](https://cezvision.com), the site used in the demo above.
The full file is 813 lines: [`examples/cezvision.SKILL.md`](examples/cezvision.SKILL.md).

It opens with three dials the agent uses to calibrate everything else:

```
DESIGN_VARIANCE:  4   // Mostly symmetric. Left-aligned hero, 2-col split rows.
MOTION_INTENSITY: 4   // CSS-only. Fade-up reveals, slide-swap button text, one marquee.
VISUAL_DENSITY:   4   // Standard SaaS, leaning airy. One idea per band.
```

Then the components, with the exact CSS from the site, including the hover behavior:

```css
.btn { display: inline-flex; align-items: center; gap: 1em; padding: 0.2em 0.25em 0.2em 1em;
  background-color: var(--cyan); color: var(--text-on-cyan); border: none; border-radius: 2em;
  font-family: "DM Sans", Arial, sans-serif; font-size: 1em; cursor: pointer; transition: opacity 0.2s; }
.btn-text-hover { position: absolute; transform: translate3d(0, 100%, 0); }
.btn:hover .btn-text { transform: translate3d(0, -100%, 0); }
.btn:hover .btn-text-hover { transform: translateZ(0); transition: transform 0.3s; }
```

<details>
<summary><b>All ten sections</b></summary>

1. Active baseline configuration (the three dials)
2. Default architecture and conventions (framework, styling policy, icons, breakpoints, `:root` tokens)
3. Design engineering directives (site-specific rules for type, color, layout, materials)
4. Component recipes (buttons, nav, hero, cards, CTA band, footer, dialogs)
5. Animation and motion system (keyframes, reveals, hover vocabulary)
6. Spacing and layout system
7. AI tells: forbidden patterns for this style
8. The creative arsenal (techniques specific to the site)
9. Component architecture
10. Final pre-flight check

</details>

## How it works

```mermaid
flowchart LR
    A["URL"] --> B["Crawler<br/>Puppeteer, 3 viewports"]
    B --> C["Source CSS<br/>variables, keyframes, font faces"]
    B --> D["Computed styles<br/>colors, type, spacing, components"]
    B --> E["HTML structure<br/>skeleton, class naming, landmarks"]
    C --> F["Pattern detector<br/>design archetypes"]
    D --> F
    E --> F
    F --> G["Claude"]
    G -->|"SSE stream"| H["SKILL.md"]
```

| Step | File | What it does |
|---|---|---|
| 1. Screenshots | `server/services/crawler.ts` | Loads the page in headless Chrome at 1440, 768 and 390 px wide, scrolls to trigger lazy content, captures the hero and the full page. |
| 2. Source CSS | `server/services/sourceExtractor.ts` | Reads inline and linked stylesheets (cross-origin ones server-side), then `cssFilter.ts` keeps the parts that matter: `:root` variables, keyframes, font faces, component selectors. |
| 3. Computed styles | `server/services/computedExtractor.ts` | Runs `getComputedStyle` on buttons, cards, inputs, nav, badges and text. Finds hover states by walking the stylesheets, detects animation libraries (GSAP, AOS, Locomotive, Barba). |
| 4. Structure | `server/services/htmlExtractor.ts` | Builds a DOM skeleton, a section outline, class naming patterns, inline style tricks and data attributes. |
| 5. Patterns | `server/services/patternDetector.ts` | Classifies the card system, button style, color, type, motion and spacing strategy. |
| Generation | `server/services/skillGenerator.ts` | Sends the screenshots and all of the above to Claude and streams the `SKILL.md` back to the browser over SSE. |

Claude is told to trust the measured values over its reading of the screenshot, and to copy gradients,
keyframes and variables exactly instead of approximating them.

## Quick start

You need **Node.js 20+**, an **[Anthropic API key](https://console.anthropic.com/)** and a free
**[Supabase](https://supabase.com/)** project. Puppeteer downloads its own Chrome on install.

```sh
git clone https://github.com/CezarProX/designclaw.git
cd designclaw
npm install
cp .env.example .env    # then fill in the keys below
npm run dev
```

Frontend on http://localhost:8080, backend on http://localhost:3001.

### Environment

| Variable | Required | What it is |
|---|:---:|---|
| `ANTHROPIC_API_KEY` | yes | Your Anthropic key (`sk-ant-...`). |
| `ANTHROPIC_BASE_URL` | | An Anthropic-compatible proxy. Defaults to `https://api.anthropic.com/v1`. |
| `ANTHROPIC_MODEL` | | Model for Fast mode. Default `claude-sonnet-4-6`. |
| `ANTHROPIC_MODEL_OPUS` | | Model for Pro mode. Default `claude-opus-4-8`. |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | yes | Server-side access. The service role key stays on the server. |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | yes | Browser access. Anon key only. |
| `PORT` | | Backend port. Default `3001`. |
| `CORS_ORIGINS` | | Extra allowed origins, comma-separated. |

> [!WARNING]
> Anything prefixed with `VITE_` ends up in the browser bundle. Put only the anon key there, never the service role key.

### Database

The app expects these Supabase objects:

- **Tables:** `profiles`, `extractions`, `regenerations`, `screenshots`
- **Storage buckets:** `screenshots`, `avatars`

There is no migration file yet. Create the columns to match how `server/` and `src/stores/` use them,
and turn on Row-Level Security so each user only sees their own rows.

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Frontend and backend together |
| `npm run dev:client` | Frontend only |
| `npm run dev:server` | Backend only |
| `npm run build` | Production build of the frontend |
| `npm run build:server` | Type-check and build the backend |
| `npm run lint` | ESLint |

## Deployment

- **Backend:** needs Chrome for Puppeteer, so run it on a long-lived server such as Railway or Fly.io. Serverless functions will not work.
- **Frontend:** a static Vite build. Vercel, Netlify or any static host. Add its URL to `CORS_ORIGINS`.
- **Limits:** the server rate-limits each user to 5 extractions and 20 AI generations per hour. Set a spend cap on your Anthropic account as well.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite, TypeScript, Tailwind CSS, shadcn/ui (Radix), Zustand |
| Editor | Monaco, react-markdown |
| Backend | Node.js, Hono, server-sent events |
| Crawling | Puppeteer (headless Chrome) |
| AI | Anthropic Claude API |
| Data | Supabase (auth, Postgres, storage) |

## Project structure

```
designclaw/
├── src/                  React frontend: pages, components, Zustand stores
├── server/
│   ├── routes/           /api/extract, /api/history, /api/narrative, /api/regenerate, /api/admin
│   ├── services/         crawler, extractors, pattern detector, skill generator, job runner
│   ├── prompts/          system prompt and user prompt builder
│   └── utils/            Anthropic client, Supabase client, CSS filter
├── examples/             a real generated SKILL.md
└── docs/media/           the images in this README
```

For a deeper walkthrough of the pipeline, see [`.claude/CLAUDE.md`](.claude/CLAUDE.md).

## Contributing

Issues and pull requests are welcome. Keep changes focused, run `npm run lint` before you open a PR,
and never commit a `.env` file.

## License

[MIT](LICENSE)
