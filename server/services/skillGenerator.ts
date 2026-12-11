import { callAnthropic } from '../utils/anthropic.js';
import { getProvider } from '../utils/settings.js';
import { streamFromClaudeCode } from '../utils/claudeCode.js';
import { filterRelevantCSS } from '../utils/cssFilter.js';
import { SYSTEM_PROMPT, SECTION_REGENERATION_PROMPT, partialPassNote } from '../prompts/system.js';
import { buildVisualReferences, imageDimensions } from '../prompts/visualReferences.js';
import { tilesFromStoredScreenshot } from './crawler.js';
import { applyReviewEdits, normalizeSectionName } from './reviewMerge.js';
import { NARRATIVE_SYSTEM_PROMPT } from '../prompts/narrative.js';
import { SAMPLE_SYSTEM_PROMPT } from '../prompts/sample.js';
import { prepareSampleHtml } from '../utils/sampleHtml.js';
import { buildUserPrompt, buildNarrativeUserPrompt, buildRegenerationPrompt, promptSafeData, blueprintBlock, fontPlanBlock } from '../prompts/userPromptBuilder.js';
import type {
  GenerationInput,
  RegenerationInput,
  ExtractedDesignData,
  DetectedPatterns,
  HtmlStructure,
  EnrichedPalette,
} from '../types.js';

// Logical model names; resolved per call so a provider switch in Settings applies
// immediately. With a local Claude account, the CLI aliases track the newest model.
const SONNET_MODEL = 'sonnet';
const OPUS_MODEL = 'opus';

function resolveModel(model: string, useClaudeCode: boolean): string {
  if (model === SONNET_MODEL) {
    return process.env.ANTHROPIC_MODEL || (useClaudeCode ? 'sonnet' : 'claude-sonnet-4-6');
  }
  if (model === OPUS_MODEL) {
    return process.env.ANTHROPIC_MODEL_OPUS || (useClaudeCode ? 'opus' : 'claude-opus-4-8');
  }
  return model;
}

const SINGLE_PASS_MAX_TOKENS = 32_000;
const REVIEW_MAX_TOKENS = 6_000;
const SAMPLE_MAX_TOKENS = 16_000;

function slog(level: 'info' | 'warn' | 'error', msg: string) {
  console[level](`[${new Date().toISOString()}] [stream] [${level}] ${msg}`);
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

export function buildCanonicalTokenBlock(sourceCSS: string, data: ExtractedDesignData): string {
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

const MARKDOWN_OUTPUT_NOTE = '\n\nIMPORTANT: Respond with plain text markdown only. Do NOT use any tools or function calls. Output the content directly. DO NOT wrap your response in ```markdown blocks.';

/**
 * Make a streaming call to the Anthropic Messages endpoint and yield text chunks.
 * Retries on tool_use attempts and transient upstream errors (5xx, overloaded).
 */
export async function* streamFromAnthropic(
  model: string,
  systemPrompt: string,
  userContent: Array<{ type: string; [key: string]: unknown }>,
  maxTokens = 8192,
  outputNote = MARKDOWN_OUTPUT_NOTE,
): AsyncGenerator<string> {
  // Always include anti-tool instruction — some endpoints attempt tool_use on
  // the first attempt, wasting 30-60s per pass otherwise
  const content = [
    ...userContent,
    { type: 'text' as const, text: outputNote },
  ];

  const useClaudeCode = getProvider() === 'claude-code';
  const resolvedModel = resolveModel(model, useClaudeCode);

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    if (useClaudeCode) {
      try {
        yield* streamFromClaudeCode({ model: resolvedModel, systemPrompt, content, maxTokens });
        return;
      } catch (err) {
        if (isTransientError(err) && attempt < MAX_RETRIES) {
          slog('warn', `Transient error (${err instanceof Error ? err.message.slice(0, 80) : 'unknown'}), retrying in 10s (attempt ${attempt + 1}/${MAX_RETRIES})`);
          await new Promise((r) => setTimeout(r, 10_000));
          continue;
        }
        throw err;
      }
    }

    const response = await callAnthropic({
      model: resolvedModel,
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
  const { screenshots, sourceCSS, sourceCSSIsFiltered, detectedPatterns, htmlStructure, model } = input;
  // Strip base64 font payloads before any pass sees the data (Opus pass 1 dumps typography raw)
  const extractedData = promptSafeData(input.extractedData);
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
    ...buildVisualReferences(screenshots, { includeMobile: true }),
    { type: 'text', text: userPrompt },
  ];

  // 600-1000 lines of CSS-heavy markdown can run 15-25K tokens; leave headroom over the old 16K cap.
  yield* streamFromAnthropic(model, SYSTEM_PROMPT, content, SINGLE_PASS_MAX_TOKENS);
}

/**
 * Collect all chunks from a streaming generator into a string.
 */
export async function collectStream(gen: AsyncGenerator<string>): Promise<string> {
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
  const imgs = buildVisualReferences(screenshots);
  const imgsWithMobile = buildVisualReferences(screenshots, { includeMobile: true });

  slog('info', 'Opus multi-pass: launching passes 1-3 in parallel');

  // ── Passes 1-3 in parallel ──
  const pass1 = collectStream(streamFromAnthropic(model, SYSTEM_PROMPT, [
    ...imgs,
    { type: 'text', text: `${partialPassNote(180)}

Generate ONLY these sections of a SKILL.md — DO NOT generate any other sections:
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

${fontPlanBlock(data)}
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
    { type: 'text', text: `${partialPassNote(340)}

Generate ONLY these sections of a SKILL.md — DO NOT generate any other sections:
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

${fontPlanBlock(data)}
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
    ...imgsWithMobile,
    { type: 'text', text: `${partialPassNote(260)}

Generate ONLY these sections of a SKILL.md — DO NOT generate any other sections:
6. ## 6. SPACING & LAYOUT SYSTEM
7. ## 7. AI TELLS — FORBIDDEN PATTERNS
8. ## 8. THE CREATIVE ARSENAL (Site-Specific Techniques)
9. ## 9. SECTION BLUEPRINTS (Composition System)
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

${fontPlanBlock(data)}
${blueprintBlock(data)}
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
    'section blueprints',
    'section blueprints (composition system)',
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

Find these issues:
1. Variable naming conflicts — recipes referencing variables not defined in :root
2. Value contradictions — one colour appearing as two different values (keep the computed-data value)
3. Rule contradictions — a directive or AI TELL saying "never X" while a recipe uses X
4. Broken markdown formatting — unclosed code fences, broken tables

OUTPUT FORMAT (strict — edits are applied automatically as exact string replacements):
EDIT: <section heading>
<<<FIND
<text copied EXACTLY from the draft, a few lines, unique in the document>
===
<the corrected text>
>>>

- One EDIT block per fix, at most 15. Keep FIND short but unique; copy it character for character.
- To add missing :root variables, FIND the last variable line of the :root block and REPLACE it with that line plus the new ones.
- Do NOT rewrite whole sections and do NOT output an "Errata" or "Refinements" section.
- If no issues are found, output exactly: "No corrections needed."

## FULL DRAFT TO REVIEW
${combined}` },
  ], REVIEW_MAX_TOKENS));

  yield applyReviewEdits(combined, reviewOutput);
}

/**
 * Stored extractions only keep full-page PNGs; rebuild the AI bands from them so
 * long pages aren't reduced to the hero image.
 */
async function withStoredTiles(
  screenshots: GenerationInput['screenshots'],
  data: ExtractedDesignData,
): Promise<GenerationInput['screenshots']> {
  if (screenshots.desktopTiles?.length || screenshots.sectionCrops?.length) return screenshots;
  const dims = imageDimensions(screenshots.desktop);
  if (!dims || dims.mediaType !== 'image/png' || dims.height <= 900) return screenshots;
  try {
    // Prefer the exact blueprint sections, so "Section N" still has its picture
    const sections = (data.composition?.sections ?? []).map((s, i) => ({ ...s, number: i + 1 })).filter((s) => !s.isHero && s.top < dims.height - 200);
    if (sections.length >= 2) {
      const cut = await tilesFromStoredScreenshot(screenshots.desktop, dims.width, dims.height, sections);
      if (cut.length === sections.length) {
        return { ...screenshots, sectionCrops: cut.map((d, i) => ({ number: sections[i].number, data: d })) };
      }
    }
    const desktopTiles = await tilesFromStoredScreenshot(screenshots.desktop, dims.width, dims.height);
    return desktopTiles.length ? { ...screenshots, desktopTiles } : screenshots;
  } catch (err) {
    slog('warn', `Could not cut tiles from stored screenshot: ${err instanceof Error ? err.message : 'unknown'}`);
    return screenshots;
  }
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
    ...buildVisualReferences(await withStoredTiles(screenshots, extractedData), { includeMobile: true }),
    { type: 'text', text: userPrompt },
  ];

  yield* streamFromAnthropic(selectedModel, NARRATIVE_SYSTEM_PROMPT, content, SINGLE_PASS_MAX_TOKENS);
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

/**
 * Build the "proof" sample: a new page fragment written from the SKILL.md alone
 * (no screenshots, no extracted data), so it shows what another AI would produce
 * with nothing but the file. Returns sanitized, self-contained HTML.
 */
export async function generateSampleHtml(input: {
  readonly skillMd: string;
  readonly fontSources?: readonly string[];
  /** Builder model; defaults to the fast model. */
  readonly model?: string;
}): Promise<string> {
  const raw = await collectStream(streamFromAnthropic(input.model ?? SONNET_MODEL, SAMPLE_SYSTEM_PROMPT, [
    { type: 'text', text: input.skillMd },
  ], SAMPLE_MAX_TOKENS));
  // The site's own embedded fonts are deliberately not injected: whoever builds
  // from the skill will not have them, so the proof must not either.
  const html = prepareSampleHtml(raw);
  if (!html) throw new Error('The model did not return an HTML document for the sample.');
  return html;
}
