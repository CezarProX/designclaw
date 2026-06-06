import { callAnthropic } from '../utils/anthropic.js';
import { filterRelevantCSS } from '../utils/cssFilter.js';
import { SYSTEM_PROMPT, SECTION_REGENERATION_PROMPT } from '../prompts/system.js';
import { NARRATIVE_SYSTEM_PROMPT } from '../prompts/narrative.js';
import { buildUserPrompt, buildNarrativeUserPrompt, buildRegenerationPrompt } from '../prompts/userPromptBuilder.js';
import type {
  GenerationInput,
  RegenerationInput,
  ExtractedDesignData,
  DetectedPatterns,
  HtmlStructure,
  EnrichedPalette,
} from '../types.js';

const SONNET_MODEL = process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-6';
const OPUS_MODEL = process.env.ANTHROPIC_MODEL_OPUS || 'claude-opus-4-8';

function slog(level: 'info' | 'warn' | 'error', msg: string) {
  console[level](`[${new Date().toISOString()}] [stream] [${level}] ${msg}`);
}

function normalizeSectionName(value: string): string {
  return value
    .trim()
    .replace(/^##\s+/, '')
    .replace(/^\d+\.\s*/, '')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function replaceFrontmatter(doc: string, replacement: string): string {
  const trimmed = replacement.trim();
  if (!trimmed) return doc;

  if (/^---[\s\S]*?---\s*/.test(doc)) {
    return doc.replace(/^---[\s\S]*?---\s*/, `${trimmed}\n\n`);
  }

  return `${trimmed}\n\n${doc.trimStart()}`;
}

function replaceSectionBlock(doc: string, sectionName: string, replacement: string): string {
  const normalizedTarget = normalizeSectionName(sectionName);
  if (!normalizedTarget) return doc;

  if (normalizedTarget.includes('frontmatter')) {
    return replaceFrontmatter(doc, replacement);
  }

  const headingPattern = /^##\s+(.+)$/gm;
  const matches = [...doc.matchAll(headingPattern)];

  for (let i = 0; i < matches.length; i++) {
    const heading = matches[i][1] || '';
    if (normalizeSectionName(heading) !== normalizedTarget) continue;

    const start = matches[i].index ?? 0;
    const end = i + 1 < matches.length ? (matches[i + 1].index ?? doc.length) : doc.length;
    const block = replacement.trim().startsWith('## ')
      ? replacement.trim()
      : `## ${heading}\n${replacement.trim()}`;

    return `${doc.slice(0, start)}${block}\n\n${doc.slice(end).trimStart()}`.trim();
  }

  return doc;
}

function applyReviewCorrections(doc: string, reviewOutput: string): string {
  const review = reviewOutput.trim();
  if (!review || /^no corrections needed\.?$/i.test(review)) {
    return doc;
  }

  const fixPattern = /^FIX:\s*(.+)\n([\s\S]*?)(?=^FIX:\s*|$)/gm;
  let merged = doc;
  let fixCount = 0;

  for (const match of review.matchAll(fixPattern)) {
    const sectionName = match[1]?.trim() || '';
    const replacement = match[2]?.trim() || '';
    if (!sectionName || !replacement) continue;
    merged = replaceSectionBlock(merged, sectionName, replacement);
    fixCount++;
  }

  if (fixCount === 0) {
    slog('warn', `Review output could not be merged cleanly: ${review.slice(0, 200)}`);
    return doc;
  }

  slog('info', `Merged ${fixCount} review correction(s) into final document`);
  return merged;
}

function buildCssFilterHints(html: HtmlStructure, data: ExtractedDesignData) {
  return {
    classNames: [
      ...Object.values(html.classMap).flat(),
      ...html.sectionOutline.flatMap((section) => section.classes.split(/\s+/).filter(Boolean)),
    ],
    selectors: [
      ...data.components.buttons.map((button) => button.selector),
      ...data.components.cards.map((card) => card.selector),
      ...data.components.inputs.map((input) => input.selector),
      ...data.components.badges.map((badge) => badge.selector),
      ...data.layout.gridPatterns.map((grid) => grid.selector),
    ],
  };
}

function extractCanonicalTokenBlock(sourceCSS: string): string | null {
  const matches = [...sourceCSS.matchAll(/:root\s*{[\s\S]*?}/g)].map((match) => match[0].trim());
  if (matches.length === 0) return null;
  return matches.slice(0, 2).join('\n\n');
}

function buildFallbackTokenBlock(data: ExtractedDesignData): string {
  const tokens = new Map<string, string>();

  const addToken = (name: string, value: string | undefined) => {
    if (!value || value === 'none' || value === 'normal' || value === '0px') return;
    if (tokens.has(name)) return;
    tokens.set(name, value);
  };

  addToken('--bg-page', data.colors.backgrounds[0]);
  addToken('--bg-surface', data.colors.backgrounds[1] || data.components.cards[0]?.background);
  addToken('--text-primary', data.colors.textColors[0]);
  addToken('--text-secondary', data.colors.textColors[1]);
  addToken('--border-subtle', data.colors.borders[0]);
  addToken('--accent-primary', data.colors.accents[0] || data.components.buttons[0]?.background);
  addToken('--accent-secondary', data.colors.accents[1]);
  addToken('--radius-card', data.radii.cardRadius);
  addToken('--radius-button', data.radii.buttonRadius);
  addToken('--radius-input', data.radii.inputRadius);
  addToken('--shadow-card', data.shadows.cardShadow);
  addToken('--shadow-elevated', data.shadows.elevatedShadow);

  return [
    ':root {',
    ...[...tokens.entries()].map(([name, value]) => `  ${name}: ${value};`),
    '}',
  ].join('\n');
}

function buildCanonicalTokenBlock(sourceCSS: string, data: ExtractedDesignData): string {
  return extractCanonicalTokenBlock(sourceCSS) || buildFallbackTokenBlock(data);
}

/**
 * Parse Anthropic SSE stream and yield text chunks.
 * If the model tries to use tools (stop_reason=tool_use), throws ToolUseError
 * so the caller can retry.
 */
class ToolUseError extends Error {
  constructor() { super('Model attempted tool_use'); this.name = 'ToolUseError'; }
}

async function* parseAnthropicStream(response: Response): AsyncGenerator<string> {
  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let chunkCount = 0;
  let thinkingChunks = 0;
  let totalTextLen = 0;
  const startMs = Date.now();

  slog('info', 'Anthropic stream reader started');

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      const elapsed = ((Date.now() - startMs) / 1000).toFixed(1);
      slog('info', `Stream done: ${chunkCount} text, ${thinkingChunks} thinking, ${totalTextLen} chars, ${elapsed}s`);
      break;
    }

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const line of lines) {
      if (!line.startsWith('data: ')) continue;
      const data = line.slice(6).trim();
      if (data === '[DONE]') { slog('info', '[DONE]'); return; }

      try {
        const event = JSON.parse(data);

        if (event.type === 'error') {
          const msg = event.error?.message || JSON.stringify(event.error);
          slog('error', `Stream error: ${msg}`);
          throw new Error(`Anthropic stream error: ${msg}`);
        }

        if (event.type === 'message_start') {
          slog('info', `model=${event.message?.model}`);
        }

        if (event.type === 'content_block_start') {
          const t = event.content_block?.type;
          if (t === 'tool_use') {
            slog('warn', 'Model trying tool_use — will retry without');
            // Drain the rest of the stream before throwing
            try { while (!(await reader.read()).done) { /* drain */ } } catch { /* ok */ }
            throw new ToolUseError();
          }
          if (t === 'thinking' && thinkingChunks === 0) slog('info', 'Thinking...');
        }

        if (event.type === 'content_block_delta' && event.delta?.type === 'thinking_delta') {
          thinkingChunks++;
        }

        if (event.type === 'content_block_delta' && event.delta?.type === 'text_delta' && event.delta?.text) {
          chunkCount++;
          totalTextLen += event.delta.text.length;
          if (chunkCount === 1) slog('info', 'First text chunk received');
          yield event.delta.text;
        }

        if (event.type === 'message_delta') {
          const sr = event.delta?.stop_reason;
          slog('info', `stop_reason=${sr} usage=${JSON.stringify(event.usage || {})}`);
          if (sr === 'tool_use') {
            throw new ToolUseError();
          }
        }
      } catch (err) {
        if (err instanceof ToolUseError || (err instanceof Error && err.message.startsWith('Anthropic'))) throw err;
      }
    }
  }
}

const MAX_RETRIES = 2;

/**
 * Check if an error is transient and worth retrying.
 */
function isTransientError(err: unknown): boolean {
  if (err instanceof ToolUseError) return true;
  if (err instanceof Error) {
    const msg = err.message.toLowerCase();
    return msg.includes('readonly') || msg.includes('read only') ||
           msg.includes('overloaded') || msg.includes('529') ||
           msg.includes('502') || msg.includes('503');
  }
  return false;
}

/**
 * Make a streaming call to the Anthropic Messages endpoint and yield text chunks.
 * Retries on tool_use attempts and transient upstream errors (5xx, overloaded).
 */
async function* streamFromAnthropic(
  model: string,
  systemPrompt: string,
  userContent: Array<{ type: string; [key: string]: unknown }>,
  maxTokens = 8192,
): AsyncGenerator<string> {
  // Always include anti-tool instruction — some endpoints attempt tool_use on
  // the first attempt, wasting 30-60s per pass otherwise
  const content = [
    ...userContent,
    {
      type: 'text' as const,
      text: '\n\nIMPORTANT: Respond with plain text markdown only. Do NOT use any tools or function calls. Output the content directly. DO NOT wrap your response in ```markdown blocks.',
    },
  ];

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    const response = await callAnthropic({
      model,
      max_tokens: maxTokens,
      stream: true,
      system: systemPrompt,
      messages: [{ role: 'user', content }],
    });

    try {
      yield* parseAnthropicStream(response);
      return; // success
    } catch (err) {
      if (isTransientError(err) && attempt < MAX_RETRIES) {
        const delay = err instanceof ToolUseError ? 0 : 10;
        slog('warn', `Transient error (${err instanceof Error ? err.message.slice(0, 80) : 'unknown'}), retrying in ${delay}s (attempt ${attempt + 1}/${MAX_RETRIES})`);
        if (delay > 0) await new Promise((r) => setTimeout(r, delay * 1000));
        continue;
      }
      throw err;
    }
  }
}

/**
 * Generate a full SKILL.md — single-pass (Sonnet) or multi-pass (Opus).
 */
export async function* generateSkillMd(input: GenerationInput): AsyncGenerator<string> {
  const { screenshots, sourceCSS, sourceCSSIsFiltered, extractedData, detectedPatterns, htmlStructure, model } = input;
  const relevantCSS = sourceCSSIsFiltered
    ? sourceCSS.join('\n')
    : filterRelevantCSS(sourceCSS, buildCssFilterHints(htmlStructure, extractedData));
  const canonicalTokens = buildCanonicalTokenBlock(relevantCSS, extractedData);
  const selectedModel = model === 'opus' ? OPUS_MODEL : SONNET_MODEL;

  if (model === 'opus') {
    yield* multiPassGeneration(selectedModel, screenshots, relevantCSS, canonicalTokens, extractedData, detectedPatterns, htmlStructure);
  } else {
    yield* singlePassGeneration(selectedModel, screenshots, relevantCSS, canonicalTokens, extractedData, detectedPatterns, htmlStructure);
  }
}

/**
 * Single-pass: one call with desktop screenshot + all data.
 */
async function* singlePassGeneration(
  model: string,
  screenshots: GenerationInput['screenshots'],
  sourceCSS: string,
  canonicalTokens: string,
  data: ExtractedDesignData,
  patterns: DetectedPatterns,
  html: HtmlStructure,
): AsyncGenerator<string> {
  const userPrompt = buildUserPrompt(sourceCSS, data, patterns, html, canonicalTokens);

  const content: Array<{ type: string; [key: string]: unknown }> = [
    { type: 'text', text: 'Visual Reference 1: Hero Viewport (Pristine layout, high fidelity colors/fonts)' },
    {
      type: 'image',
      source: {
        type: 'base64',
        media_type: 'image/png',
        data: screenshots.desktopHero,
      },
    },
    { type: 'text', text: 'Visual Reference 2: Full Scrolled Page (For spacing, layout, and component flow)' },
    {
      type: 'image',
      source: {
        type: 'base64',
        media_type: 'image/png',
        data: screenshots.desktop,
      },
    },
    {
      type: 'text',
      text: userPrompt,
    },
  ];

  // Add mobile screenshot if available
  if (screenshots.mobile) {
    content.splice(1, 0, {
      type: 'image',
      source: {
        type: 'base64',
        media_type: 'image/png',
        data: screenshots.mobile,
      },
    });
  }

  yield* streamFromAnthropic(model, SYSTEM_PROMPT, content, 16384);
}

/**
 * Collect all chunks from a streaming generator into a string.
 */
async function collectStream(gen: AsyncGenerator<string>): Promise<string> {
  let result = '';
  for await (const chunk of gen) {
    result += chunk;
  }
  return result;
}

/**
 * Multi-pass generation for higher quality (Opus mode):
 * Passes 1-3 run IN PARALLEL (different data slices, no dependencies).
 * Pass 4 (review) runs after, and its corrections are merged into the draft
 * before the final document is emitted.
 */
async function* multiPassGeneration(
  model: string,
  screenshots: GenerationInput['screenshots'],
  sourceCSS: string,
  canonicalTokens: string,
  data: ExtractedDesignData,
  patterns: DetectedPatterns,
  html: HtmlStructure,
): AsyncGenerator<string> {
  const imgs = [
    { type: 'text' as const, text: 'Visual Reference 1: Hero Viewport' },
    {
      type: 'image' as const,
      source: { type: 'base64' as const, media_type: 'image/png' as const, data: screenshots.desktopHero },
    },
    { type: 'text' as const, text: 'Visual Reference 2: Full Scrolled Page' },
    {
      type: 'image' as const,
      source: { type: 'base64' as const, media_type: 'image/png' as const, data: screenshots.desktop },
    },
  ];

  slog('info', 'Opus multi-pass: launching passes 1-3 in parallel');

  // ── Passes 1-3 in parallel ──
  const pass1 = collectStream(streamFromAnthropic(model, SYSTEM_PROMPT, [
    ...imgs,
    { type: 'text', text: `Generate ONLY these sections of a SKILL.md — DO NOT generate any other sections:
1. The frontmatter (---name/description---)
2. ## 1. ACTIVE BASELINE CONFIGURATION
3. ## 2. DEFAULT ARCHITECTURE & CONVENTIONS
4. ## 3. DESIGN ENGINEERING DIRECTIVES (Site-Specific Bias Correction)

STOP after Design Engineering Directives. Do NOT continue into Component Recipes or any later section.

CRITICAL:
- Section 1 must set the three dials using the extracted pattern data and screenshot evidence.
- Section 2 must include the exact Tailwind/:root token block below. Reuse that namespace exactly.
- Section 3 must produce 6-8 strict, site-specific rules using exact extracted values.

## SOURCE CSS
\`\`\`css
${sourceCSS}
\`\`\`

## CANONICAL TOKEN BLOCK
\`\`\`css
${canonicalTokens}
\`\`\`

## FOUNDATION DATA
\`\`\`json
${JSON.stringify({
  colors: data.colors,
  typography: data.typography,
  spacing: data.spacing,
  radii: data.radii,
  shadows: data.shadows,
  layout: data.layout,
  meta: data.meta,
}, null, 2)}
\`\`\`

## HTML CONTEXT
\`\`\`json
${JSON.stringify({
  sectionOutline: html.sectionOutline.slice(0, 12),
  landmarks: html.landmarks.slice(0, 12),
  classMap: html.classMap,
}, null, 2)}
\`\`\`

Mode: ${patterns.modeDetected}, Color strategy: ${patterns.colorStrategy}, Typography: ${patterns.typographyStrategy}, Motion: ${patterns.motionStrategy}, Spacing: ${patterns.spacingStrategy}` },
  ], 8192));

  const pass2 = collectStream(streamFromAnthropic(model, SYSTEM_PROMPT, [
    ...imgs,
    { type: 'text', text: `Generate ONLY these sections of a SKILL.md — DO NOT generate any other sections:
4. ## 4. COMPONENT RECIPES (Copy-Paste Ready)
5. ## 5. ANIMATION & MOTION SYSTEM

DO NOT include frontmatter, Baseline Configuration, Architecture, or Design Engineering Directives — those are handled separately.
STOP after Animation & Motion. Do NOT continue into Spacing or any later section.

CRITICAL RULES:
- Reference the canonical variable names below instead of inventing a new namespace.
- Every component recipe must be COMPLETE — all properties, all states, all closing braces. Fewer complete components > many truncated ones.
- Every animation name used in a component MUST have a full @keyframes block in the Animation & Motion section.

## CANONICAL TOKEN BLOCK
\`\`\`css
${canonicalTokens}
\`\`\`

## SOURCE CSS
\`\`\`css
${sourceCSS}
\`\`\`

## COMPONENTS
\`\`\`json
${JSON.stringify(data.components, null, 2)}
\`\`\`

## ANIMATIONS (CSS)
Transitions: ${data.animations.transitions.length} rules
\`\`\`json
${JSON.stringify(data.animations.transitions.slice(0, 10), null, 2)}
\`\`\`
Keyframes: ${data.animations.keyframes.length}
\`\`\`json
${JSON.stringify(data.animations.keyframes, null, 2)}
\`\`\`
Entrance pattern: ${data.animations.entrancePattern}
Scroll behavior: ${data.animations.scrollBehavior}

## JS LIBRARIES DETECTED [CRITICAL]
${data.animations.jsLibraries.length > 0
          ? data.animations.jsLibraries.map((l: { name: string; category: string }) => `- ${l.name} (${l.category})`).join('\n')
          : 'None detected — CSS-only animations'}
${data.animations.smoothScroll.detected ? `Smooth Scroll: ${data.animations.smoothScroll.library || 'CSS'}` : ''}
${data.animations.customCursor.detected ? `Custom Cursor: follower=${data.animations.customCursor.hasFollower}` : ''}
${data.animations.textAnimations.detected ? `Text Animations: ${data.animations.textAnimations.patterns.join(', ')}` : ''}
${data.animations.hoverEffects.length > 0 ? `Hover Effects:\n${data.animations.hoverEffects.slice(0, 8).map((h: { selector: string; effect: string }) => `  - ${h.selector}: ${h.effect}`).join('\n')}` : ''}
${data.animations.pageTransitions.detected ? `Page Transitions: ${data.animations.pageTransitions.library}` : ''}
${data.animations.scrollSnap.detected ? `Scroll Snap: ${data.animations.scrollSnap.snapType}` : ''}

Card system: ${patterns.cardSystem}, Button: ${patterns.buttonStyle}, Motion: ${patterns.motionStrategy}` },
  ], 16384));

  const pass3 = collectStream(streamFromAnthropic(model, SYSTEM_PROMPT, [
    ...imgs,
    { type: 'text', text: `Generate ONLY these sections of a SKILL.md — DO NOT generate any other sections:
6. ## 6. SPACING & LAYOUT SYSTEM
7. ## 7. AI TELLS — FORBIDDEN PATTERNS
8. ## 8. THE CREATIVE ARSENAL (Site-Specific Techniques)
9. ## 9. THE COMPONENT ARCHITECTURE PARADIGM
10. ## 10. FINAL PRE-FLIGHT CHECK

DO NOT include frontmatter, Baseline, Architecture, Design Directives, Component Recipes, or Animation — those are handled separately.
STOP after Final Pre-Flight Check. Do NOT continue into later sections.

## SOURCE CSS
\`\`\`css
${sourceCSS}
\`\`\`

## CANONICAL TOKEN BLOCK
\`\`\`css
${canonicalTokens}
\`\`\`

## LAYOUT
\`\`\`json
${JSON.stringify(data.layout, null, 2)}
\`\`\`

## SPACING
\`\`\`json
${JSON.stringify(data.spacing, null, 2)}
\`\`\`

## COMPONENT SNAPSHOT
\`\`\`json
${JSON.stringify({
  navigation: data.components.navigation,
  cards: data.components.cards.slice(0, 6),
  buttons: data.components.buttons.slice(0, 6),
  badges: data.components.badges.slice(0, 6),
}, null, 2)}
\`\`\`

Spacing: ${patterns.spacingStrategy}, Mode: ${patterns.modeDetected}, Card system: ${patterns.cardSystem}, Button style: ${patterns.buttonStyle}` },
  ], 8192));

  // Wait for all 3 to complete in parallel
  const [rawP1, rawP2, rawP3] = await Promise.all([pass1, pass2, pass3]);
  
  const stripMarkdownBlock = (t: string) => {
    let clean = t.trim();
    if (clean.startsWith('```markdown')) clean = clean.substring(11).trimStart();
    else if (clean.startsWith('```md')) clean = clean.substring(5).trimStart();
    else if (clean.startsWith('```')) clean = clean.substring(3).trimStart();
    
    if (clean.endsWith('```')) clean = clean.substring(0, clean.length - 3).trimEnd();
    return clean;
  };

  const p1 = stripMarkdownBlock(rawP1);
  const p2 = stripMarkdownBlock(rawP2);
  const p3 = stripMarkdownBlock(rawP3);

  slog('info', `Opus parallel done: p1=${p1.length}ch p2=${p2.length}ch p3=${p3.length}ch`);

  // Deduplicate: strip any section from a pass that doesn't belong to it.
  // This prevents e.g. Pass 2 from re-generating ## Design Philosophy.
  const pass1Sections = new Set([
    'active baseline configuration',
    'default architecture & conventions',
    'design engineering directives',
    'design engineering directives (site-specific bias correction)',
  ]);
  const pass2Sections = new Set([
    'component recipes',
    'component recipes (copy-paste ready)',
    'animation & motion',
    'animation & motion system',
  ]);
  const pass3Sections = new Set([
    'spacing & layout system',
    'ai tells',
    'ai tells - forbidden patterns',
    'ai tells — forbidden patterns',
    'the creative arsenal',
    'the creative arsenal (site-specific techniques)',
    'the component architecture paradigm',
    'final pre-flight check',
  ]);

  const stripForeignSections = (text: string, allowed: Set<string>): string => {
    // Split on ## headings, keep only allowed ones + frontmatter/non-heading content
    const parts = text.split(/^(## .+)$/gm);
    let result = '';
    let keep = true;
    for (const part of parts) {
      const headingMatch = part.match(/^## (.+)$/);
      if (headingMatch) {
        keep = allowed.has(normalizeSectionName(headingMatch[1] || ''));
      }
      if (keep) result += part;
    }
    return result.trim();
  };

  const clean1 = stripForeignSections(p1, pass1Sections);
  // Keep frontmatter (---) from p1 — it's only in pass 1
  const frontmatterMatch = p1.match(/^---[\s\S]*?---/);
  const frontmatter = frontmatterMatch ? frontmatterMatch[0] + '\n\n' : '';
  const clean1Body = clean1.replace(/^---[\s\S]*?---\s*/, '');

  const combined = (frontmatter + clean1Body + '\n\n' + stripForeignSections(p2, pass2Sections) + '\n\n' + stripForeignSections(p3, pass3Sections)).trim();

  // ── Pass 4: Review + Polish (needs all 3) ──
  slog('info', 'Opus pass 4: review + polish');
  const reviewOutput = await collectStream(streamFromAnthropic(model, SYSTEM_PROMPT, [
    ...imgs,
    { type: 'text', text: `You are reviewing a complete SKILL.md draft for final polish. The full draft is below.

Your job — find and FIX these issues by outputting CORRECTED SECTIONS (not a list of problems):
1. Variable naming conflicts — if recipes reference variables not defined in :root, output the missing :root definitions
2. Value contradictions — if a color appears as two different hex values, pick the one from computed data and output the corrected line
3. Commandment contradictions — if a commandment says "never X" but a recipe uses X, output the corrected commandment
4. Broken markdown formatting — output the fixed block

RULES:
- Do NOT output an "Errata" or "Refinements" section. That is banned.
- Output ONLY the corrected blocks, prefixed with "FIX:" and the section name
- If no issues found, output exactly: "No corrections needed."
- Keep it short — just the fixes, not the entire document

## FULL DRAFT TO REVIEW
${combined}` },
  ], 4096));

  yield applyReviewCorrections(combined, reviewOutput);
}

/**
 * Generate a narrative STYLE.md from already-extracted data.
 * Called on-demand when user clicks the STYLE.md tab.
 */
export async function* generateNarrativeMd(input: GenerationInput): AsyncGenerator<string> {
  const { screenshots, sourceCSS, sourceCSSIsFiltered, extractedData, detectedPatterns, htmlStructure, model } = input;
  const relevantCSS = sourceCSSIsFiltered
    ? sourceCSS.join('\n')
    : filterRelevantCSS(sourceCSS, buildCssFilterHints(htmlStructure, extractedData));
  const selectedModel = model === 'opus' ? OPUS_MODEL : SONNET_MODEL;

  const userPrompt = buildNarrativeUserPrompt(relevantCSS, extractedData, detectedPatterns, htmlStructure);

  const content: Array<{ type: string; [key: string]: unknown }> = [
    { type: 'text', text: 'Visual Reference 1: Hero Viewport (Pristine layout, high fidelity colors/fonts)' },
    {
      type: 'image',
      source: {
        type: 'base64',
        media_type: 'image/png',
        data: screenshots.desktopHero,
      },
    },
    { type: 'text', text: 'Visual Reference 2: Full Scrolled Page (For spacing, layout, and component flow)' },
    {
      type: 'image',
      source: {
        type: 'base64',
        media_type: 'image/png',
        data: screenshots.desktop,
      },
    },
    {
      type: 'text',
      text: userPrompt,
    },
  ];

  if (screenshots.mobile) {
    content.splice(1, 0, {
      type: 'image',
      source: {
        type: 'base64',
        media_type: 'image/png',
        data: screenshots.mobile,
      },
    });
  }

  yield* streamFromAnthropic(selectedModel, NARRATIVE_SYSTEM_PROMPT, content, 16384);
}

/**
 * Generate a short design tagline (2-5 words) and one-sentence description.
 * Runs in parallel with SKILL.md generation — lightweight, fast call.
 */
export async function generateDesignTagline(input: {
  readonly screenshots: { readonly desktopHero: string; readonly desktop: string };
  readonly extractedData: ExtractedDesignData;
  readonly detectedPatterns: DetectedPatterns;
}): Promise<{ tagline: string; description: string }> {
  const { screenshots, extractedData, detectedPatterns } = input;

  const systemPrompt = `You are a design analyst. Given a website screenshot and extracted design data, produce:
1. A creative tagline (2-5 words) that captures the design's visual essence and mood. Examples: "Dark Luxury Design", "Brutalist Code Lab", "Warm Editorial Craft", "Neon Glass Dashboard", "Minimal Swiss Grid". Be specific and evocative — avoid generic labels.
2. A one-sentence description (under 30 words) summarizing the design's key characteristics — mention the dominant visual traits like color scheme, typography, component style, and motion.

Respond in EXACTLY this JSON format, nothing else:
{"tagline": "...", "description": "..."}`;

  const content: Array<{ type: string; [key: string]: unknown }> = [
    {
      type: 'image',
      source: {
        type: 'base64',
        media_type: 'image/png',
        data: screenshots.desktopHero,
      },
    },
    {
      type: 'text',
      text: `Analyze this website design.

Detected patterns: ${JSON.stringify(detectedPatterns)}
Dark mode: ${extractedData.meta.darkMode}
Font families: ${extractedData.typography.fontFamilies.join(', ')}
Color strategy: ${detectedPatterns.colorStrategy}
Gradients: ${extractedData.colors.gradients.length > 0 ? 'yes' : 'no'}
Button style: ${detectedPatterns.buttonStyle}
Card system: ${detectedPatterns.cardSystem}
Motion: ${detectedPatterns.motionStrategy}
Spacing: ${detectedPatterns.spacingStrategy}
Sections: ${extractedData.layout.sectionCount}
Button radius: ${extractedData.radii.buttonRadius}
Entrance pattern: ${extractedData.animations.entrancePattern}

Respond with the JSON only.`,
    },
  ];

  let raw = '';
  for await (const chunk of streamFromAnthropic(SONNET_MODEL, systemPrompt, content, 256)) {
    raw += chunk;
  }

  try {
    // Strip markdown code fences if present
    const cleaned = raw.trim().replace(/^```json?\s*/, '').replace(/\s*```$/, '');
    const parsed = JSON.parse(cleaned) as { tagline: string; description: string };
    return {
      tagline: parsed.tagline || 'Design Analysis',
      description: parsed.description || '',
    };
  } catch {
    slog('warn', `Failed to parse tagline JSON: ${raw.slice(0, 200)}`);
    return { tagline: 'Design Analysis', description: '' };
  }
}

/**
 * Generate an enriched color palette with creative names and usage descriptions.
 * Runs in parallel with SKILL.md generation — lightweight, fast call.
 */
export async function generateColorPalette(input: {
  readonly screenshots: { readonly desktopHero: string };
  readonly extractedData: ExtractedDesignData;
  readonly detectedPatterns: DetectedPatterns;
}): Promise<EnrichedPalette> {
  const { screenshots, extractedData, detectedPatterns } = input;
  const { colors } = extractedData;

  const systemPrompt = `You are a design systems expert. Given a website screenshot and its extracted color values, produce an enriched color palette with creative names and usage descriptions.

Categorize colors into three groups:
- **brand**: The 1-3 most distinctive, identity-defining colors (primary CTA, brand color, hero gradient endpoints). These are the colors that make the site recognizable.
- **accent**: 2-5 secondary colors used for interactive elements, highlights, links, badges, or decorative purposes.
- **neutrals**: 2-5 colors used for backgrounds, text, borders, and structural elements (blacks, whites, grays, muted tones).

For each color provide:
- hex: the exact hex value (normalize rgb to hex)
- name: a creative, memorable name that reflects the color's character (e.g. "Midnight Ink", "Arctic Frost", "Signal Red"). 2-3 words max.
- description: 1-2 sentences explaining where and how this color is used on the site and its purpose in the design system.

IMPORTANT:
- Use the EXACT hex values from the extracted data — do not invent new colors
- Every color must come from the provided data
- Avoid generic names like "Blue" or "Gray" — be specific and evocative
- Descriptions should reference the actual usage context (CTAs, headings, card backgrounds, etc.)

Respond in EXACTLY this JSON format, nothing else:
{"brand": [...], "accent": [...], "neutrals": [...]}`;

  const content: Array<{ type: string; [key: string]: unknown }> = [
    {
      type: 'image',
      source: {
        type: 'base64',
        media_type: 'image/png',
        data: screenshots.desktopHero,
      },
    },
    {
      type: 'text',
      text: `Analyze the color palette of this website and produce an enriched palette.

## EXTRACTED COLORS (use these exact values)
Backgrounds: ${JSON.stringify(colors.backgrounds.slice(0, 10))}
Text colors: ${JSON.stringify(colors.textColors.slice(0, 10))}
Accents: ${JSON.stringify(colors.accents.slice(0, 10))}
Borders: ${JSON.stringify(colors.borders.slice(0, 10))}
Gradients: ${JSON.stringify(colors.gradients.slice(0, 5))}

## CONTEXT
Dark mode: ${extractedData.meta.darkMode}
Color strategy: ${detectedPatterns.colorStrategy}
Button backgrounds: ${extractedData.components.buttons.slice(0, 3).map((b) => b.background).join(', ')}
Card backgrounds: ${extractedData.components.cards.slice(0, 3).map((c) => c.background).join(', ')}
Nav background: ${extractedData.components.navigation.background}

Respond with the JSON only.`,
    },
  ];

  let raw = '';
  for await (const chunk of streamFromAnthropic(SONNET_MODEL, systemPrompt, content, 1024)) {
    raw += chunk;
  }

  try {
    const cleaned = raw.trim().replace(/^```json?\s*/, '').replace(/\s*```$/, '');
    const parsed = JSON.parse(cleaned) as EnrichedPalette;
    return {
      brand: parsed.brand || [],
      accent: parsed.accent || [],
      neutrals: parsed.neutrals || [],
    };
  } catch {
    slog('warn', `Failed to parse color palette JSON: ${raw.slice(0, 200)}`);
    return { brand: [], accent: [], neutrals: [] };
  }
}

/**
 * Regenerate a single section of the SKILL.md.
 */
export async function* regenerateSection(input: RegenerationInput): AsyncGenerator<string> {
  const { section, userContext, extractedData, sourceCSS, detectedPatterns, model } = input;
  const selectedModel = model === 'opus' ? OPUS_MODEL : SONNET_MODEL;
  const canonicalTokens = buildCanonicalTokenBlock(sourceCSS || '', extractedData);

  const prompt = buildRegenerationPrompt(
    section,
    userContext,
    sourceCSS || '',
    extractedData,
    detectedPatterns,
    canonicalTokens,
  );

  yield* streamFromAnthropic(selectedModel, SECTION_REGENERATION_PROMPT, [
    { type: 'text', text: prompt },
  ], 4096);
}
