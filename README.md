<div align="center">

<img src="docs/logo.svg" alt="Design Claw logo" width="88" height="88">

# Design Claw

### Point it at any website. Get a design kit your AI can build with.

Design Claw opens the site in a real browser, measures every color, font, spacing value, component and
animation, and turns those numbers into a design kit: a short guide, a working stylesheet and page
sections. Hand the kit to Claude Code, Cursor or any agent, and it builds new pages in that style.

[![License: MIT](https://img.shields.io/badge/license-MIT-2ea44f?style=for-the-badge)](LICENSE)
[![Claude](https://img.shields.io/badge/runs%20on-your%20Claude%20account-D97757?style=for-the-badge&logo=anthropic&logoColor=white)](#connect-claude)
[![Local](https://img.shields.io/badge/100%25-local-111113?style=for-the-badge)](#privacy-and-security)
[![TypeScript](https://img.shields.io/badge/TypeScript-React%20%2B%20Hono-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](#tech-stack)

<img src="docs/media/tour.gif" alt="Typing stripe.com into Design Claw, then scrolling the result: the style, real components, colours, type, motion, and a new site built from the kit" width="900">

[See it work](#see-it-work) · [What you get](#what-you-get) · [Quick start](#quick-start) · [Fast or Detailed](#fast-or-detailed) · [Using the kit](#using-the-kit) · [How it works](#how-it-works)

</div>

## See it work

Both pages on the right were written by an AI that was given only the kit and a product that has
nothing to do with the original site. Neither product exists.

<p align="center">
  <img src="docs/media/proof-stripe.png" alt="stripe.com next to Slipboard, a made-up marina booking product, built only from the stripe.com kit" width="900">
</p>

<p align="center">
  <img src="docs/media/proof-droppy.png" alt="getdroppy.app next to Sluice, a made-up canal lock app, built only from the getdroppy.app kit" width="900">
</p>

Every extraction can build a page like this on request, so you can judge the kit before you use it.

## Why it exists

Ask an AI to "make it look like Linear" and you get something vaguely dark with a purple gradient.
The model has no reference, only a mood. A screenshot helps a little, but it still has to guess the
hex codes, the font, the radius on the buttons and how things move.

Design Claw skips the guessing. It reads the values the browser actually renders, pulls the authored
CSS (variables, keyframes, gradients), maps the page structure, and gives all of it to Claude together
with screenshots. The kit that comes back carries the style only: never the site's copy, logo or
images. Your AI builds a new site in that style, not a copy of the old one.

## What you get

One extraction produces a design kit. You download it as a `.zip`:

| File | What it is |
|---|---|
| `SKILL.md` | A short guide for the AI: the rules of the style, how to use the other files, what to avoid. |
| `kit.css` | The design system as working CSS: variables, type, buttons, cards, motion. |
| `components.html` | A gallery of the components, built with `kit.css`. |
| `sections/<name>.html` | Page section templates (nav, hero, footer and others) with `{{slots}}` for your content. |
| `exports/tokens.css` | The kit's `:root` variables on their own. Made in the browser from `kit.css`. |
| `exports/tailwind.css` | The same tokens as a Tailwind theme. Made in the browser from `kit.css`. |

The result page has two tabs. **Overview** shows the captured site, real components drawn from the
measured styles, the colors (click to copy), the type scale in the site's own fonts, spacing and
shape, and the motion (real durations and curves). **Files** is a file explorer with an editor, so you
can read and change the kit before you download it.

On request, Design Claw also builds a **proof page**: a landing page for an unrelated product, written
from the kit alone, so you can see what the kit produces ([examples above](#see-it-work)). It costs a few
more AI calls and is saved with the extraction.

<p align="center">
  <img src="docs/media/result.png" alt="Result page: the captured site and its style on the left, the design kit with download and the prompt to paste on the right" width="900">
</p>

<p align="center">
  <img src="docs/media/components.png" alt="Components section: the site's real headline and buttons, drawn from measured styles" width="440">
  <img src="docs/media/colours.png" alt="Colours section: each colour with its name, hex value and what it is used for" width="440">
</p>

<p align="center">
  <img src="docs/media/motion.png" alt="Motion section: how fast the site reacts, what happens on hover and on scroll, with demos" width="440">
  <img src="docs/media/files.png" alt="Files tab: the kit's files in an explorer with an editor" width="440">
</p>

While it works, the progress screen says which of the two parts is being written, lists the files
that are finished, and shows the time so far.

<p align="center">
  <img src="docs/media/progress.png" alt="Progress screen: part 2 of 2, a bar, elapsed time and the list of finished files" width="820">
</p>

<div align="center">
  <img src="docs/media/history.png" alt="History page with past extractions" width="820">
  <p>Every run is saved on your computer, so you can open or download it again.</p>
</div>

## Quick start

Design Claw runs on your own computer. There are no accounts and no database: history, screenshots and
settings live in `~/.designclaw`. You need Node.js 20 or newer. Puppeteer downloads its own Chrome when
you install.

```sh
git clone https://github.com/CezarProX/designclaw.git
cd designclaw
npm install
npm run dev
```

Open http://localhost:8080. The backend runs on `127.0.0.1:3001`.

### Connect Claude

Open Settings and pick one:

- **Your Claude account.** Uses your Claude plan through the local [Claude Code](https://docs.anthropic.com/en/docs/claude-code) CLI (`claude`). Install Claude Code, then click **Sign in with Claude** in Settings. No API key needed. Extractions count against your plan's usage.
- **An [Anthropic API key](https://console.anthropic.com/)**, billed per use. Paste it in Settings. It is saved only on your computer, in `~/.designclaw/settings.json`.

<p align="center">
  <img src="docs/media/settings.png" alt="AI connection page: Design Claw linked to a Claude account, with the API key option below" width="820">
</p>

### Environment (optional)

Nothing is required. A `.env` file can set defaults. Choices saved in the app win over it.

| Variable | What it is |
|---|---|
| `AI_PROVIDER` | `claude-code` (your Claude account) or `api`. When unset: `api` if a key is set, otherwise `claude-code`. |
| `ANTHROPIC_API_KEY` | Your Anthropic key, instead of pasting it in the app. |
| `ANTHROPIC_BASE_URL` | An Anthropic-compatible proxy (API mode only). Default `https://api.anthropic.com/v1`. |
| `ANTHROPIC_MODEL` | Model for Fast mode. Default `claude-sonnet-4-6` (`sonnet` with Claude Code). |
| `ANTHROPIC_MODEL_OPUS` | Model for Detailed mode. Default `claude-opus-4-8` (`opus` with Claude Code). |
| `CLAUDE_CODE_BIN` | Path to the `claude` binary, if it is not on your `PATH`. |
| `DESIGNCLAW_DATA_DIR` | Where history and settings are stored. Default `~/.designclaw`. |
| `PORT` | Backend port. Default `3001`. |

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Frontend and backend together |
| `npm run dev:client` | Frontend only |
| `npm run dev:server` | Backend only |
| `npm run build` | Production build of the frontend |
| `npm run build:server` | Type-check and build the backend |
| `npm run lint` | ESLint |
| `npm test` | Unit tests (`tests/`) |

## Fast or Detailed

Pick the mode next to the Extract button.

<p align="center">
  <img src="docs/media/modes.png" alt="The URL bar with the Fast and Detailed toggle, Detailed selected" width="620">
</p>

| Mode | Time | Model | Result |
|---|---|---|---|
| Fast | About 5 minutes | The fast model (Sonnet by default) | A complete kit. |
| Detailed | 10 to 12 minutes | The strongest model (Opus by default) | A richer kit. |

Most of the time goes to the last step, where Claude writes the kit in two parts: first the stylesheet
and the gallery, then the guide and the page sections. The progress view shows which part is running
and which files are done. You can leave the page: the job keeps running while Design Claw stays open,
and the home page links back to it.

## Using the kit

1. Download the `.zip` and unzip it into your project.
2. Open your AI coding tool (Claude Code, Cursor or any agent that reads files) in that project.
3. Paste the prompt from the result page. It looks like this:

```
Build this with the design kit in ./example.com-design-kit. Read SKILL.md first, load kit.css,
and compose the page from the files in sections/. Make something new in this style, not a copy.
```

Add what you want built before or after it. The agent reads `SKILL.md`, links `kit.css`, and fills the
section templates with your own content.

## How it works

```mermaid
flowchart LR
    A["URL"] --> B["Crawler<br/>Puppeteer, 3 viewports"]
    B --> C["Source CSS<br/>variables, keyframes, font faces"]
    B --> D["Computed styles<br/>colors, type, spacing, components"]
    B --> E["HTML structure<br/>skeleton, class naming, section blueprints"]
    C --> F["Pattern detector<br/>design archetypes"]
    D --> F
    E --> F
    F --> G["Claude, call 1<br/>kit.css + components.html"]
    G --> H["Claude, call 2<br/>sections + SKILL.md"]
    H --> I["Design kit"]
```

| Step | File | What it does |
|---|---|---|
| 1. Screenshots | `server/services/crawler.ts` | Loads the page once in headless Chrome, scrolls to trigger lazy content, and runs the extractors on the live page. Only then does it capture the hero and full-page screenshots at 1440, 768 and 390 px wide. It also cuts crops of the real sections for the AI. |
| 2. Source CSS | `server/services/sourceExtractor.ts` | Reads each stylesheet once, including cross-origin ones. `cssRules.ts` keeps what matters within a size budget: variables, font faces, keyframes, and rules for classes that exist in the page. |
| 3. Computed styles | `server/services/computedExtractor.ts` | Runs `getComputedStyle` on buttons, cards, inputs, nav, badges and text. Finds hover states by walking the stylesheets, and detects animation libraries. |
| 4. Structure | `server/services/htmlExtractor.ts`, `sectionExtractor.ts` | Builds a DOM skeleton, class naming patterns, and a short layout description for the hero and up to five other sections. |
| 5. Patterns | `server/services/patternDetector.ts` | Classifies the card system, button style, color, type, motion and spacing strategy. |
| Generation | `server/services/kitGenerator.ts` | Two model calls. The first writes `kit.css` and `components.html`. The second writes `sections/*.html` and `SKILL.md` against that stylesheet. |

Claude is told to trust the measured values over its reading of the screenshot, and to copy gradients,
keyframes and variables exactly instead of approximating them. Files that the model returns are checked:
only `SKILL.md`, `kit.css`, `components.html` and `sections/<name>.html` are accepted, and scripts and
event handlers are removed from every `.html` file.

The proof page is also checked. A linter (`server/utils/slopLint.ts`) looks for the common marks of
AI-made pages, and the model is asked to repair what it finds, for up to two rounds.

## Privacy and security

- Design Claw is a local tool. Extractions, screenshots and settings stay in `~/.designclaw`. The only things that leave your computer are the requests to Claude (your account through the `claude` CLI, or the Anthropic API) and the requests to the site you extract.
- The backend listens on `127.0.0.1`. It rejects requests whose Host is not localhost, and write requests must come from an allowed origin and send JSON. There is no login, so do not expose it to a network.
- URLs you enter are checked before the crawl, and subresource hosts are checked too, so the crawler does not reach private addresses.
- The API key, if you use one, is stored in `~/.designclaw/settings.json` with mode 600. With the Claude Code option, the key is removed from the environment of the `claude` process so it uses your account.
- The proof page and the component gallery are written by a model from an untrusted site. They are stripped of scripts, get a content security policy, and show only inside a sandboxed iframe.
- Hosting it for other people would need a login layer, and the AI would have to run on an API key with a spend cap. A Claude subscription cannot power a service for others.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite, TypeScript, Tailwind CSS, Radix UI, Zustand |
| Editor | Monaco, react-markdown |
| Backend | Node.js, Hono, server-sent events |
| Crawling | Puppeteer (headless Chrome) |
| AI | Your Claude account via Claude Code, or the Anthropic API |
| Zip | fflate, in the browser |
| Data | Local files in `~/.designclaw` |

## Project structure

```
designclaw/
├── src/                  React frontend: pages, components, Zustand stores
├── server/
│   ├── routes/           /api/extract, /api/history, /api/sample, /api/settings
│   ├── services/         crawler, extractors, pattern detector, kit generator, job runner
│   ├── prompts/          prompts for the kit and the proof page
│   └── utils/            Anthropic and Claude Code clients, kit file parser, local store, settings, slop linter
├── tests/                unit tests
├── examples/             an example SKILL.md from the earlier single-file version
└── docs/media/           the images in this README
```

For a deeper walkthrough, see [`.claude/CLAUDE.md`](.claude/CLAUDE.md).

## Credits

The slop linter in `server/utils/slopLint.ts` draws on these projects:

- [unslop](https://github.com/heydamir/unslop) by Damir Sokolovsky, licensed CC BY 4.0.
- [taste-skill](https://github.com/leonxlnx/taste-skill) by leonxlnx.
- The anti-ai-slop reference from refero.

## Contributing

Issues and pull requests are welcome. Keep changes focused, run `npm run lint` and `npm test` before you
open a PR, and never commit a `.env` file.

## License

[MIT](LICENSE)
