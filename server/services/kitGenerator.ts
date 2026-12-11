import { streamFromAnthropic, collectStream, buildCanonicalTokenBlock } from './skillGenerator.js';
import { buildUserPrompt, promptSafeData } from '../prompts/userPromptBuilder.js';
import { imageDimensions } from '../prompts/visualReferences.js';
import { KIT_FOUNDATION_SYSTEM, KIT_FOUNDATION_TASK, KIT_GUIDE_SYSTEM, kitGuideTask, kitPageSystem, KIT_PAGE_REPAIR_SYSTEM, kitPageRepairTask } from '../prompts/kit.js';
import { parseKitFiles, sanitizeKitFiles, inlineKitCss, kitAsPrompt, revealWithoutScripts, type KitFiles } from '../utils/kitFiles.js';
import { prepareSampleHtml, extractHtmlDocument, stripActiveContent } from '../utils/sampleHtml.js';
import { lintSlop } from '../utils/slopLint.js';
import type { GenerationInput, DesignKit } from '../types.js';

const KIT_MAX_TOKENS = 32_000;
const PAGE_MAX_TOKENS = 30_000;
const PAGE_REPAIR_ROUNDS = 2;
const FILES_OUTPUT_NOTE = '\n\nIMPORTANT: Do NOT use any tools or function calls. Output the files directly, in exactly the requested "=== FILE: path ===" format, with nothing before the first file.';
const HTML_OUTPUT_NOTE = '\n\nIMPORTANT: Do NOT use any tools or function calls. Output only the HTML document.';

type Block = { type: string; [key: string]: unknown };

function klog(msg: string) {
  console.log(`[${new Date().toISOString()}] [kit] ${msg}`);
}

function image(data: string): Block {
  return { type: 'image', source: { type: 'base64', media_type: imageDimensions(data)?.mediaType ?? 'image/png', data } };
}

/** Hero first, then the real sections (or evenly spaced bands when no section was isolated). */
function siteImages(shots: GenerationInput['screenshots']): Block[] {
  const crops = shots.sectionCrops?.length ? shots.sectionCrops.map((c) => c.data) : shots.desktopTiles ?? [];
  return [
    { type: 'text', text: 'Image 1: the real site, hero viewport (1440x900).' },
    image(shots.desktopHero),
    ...crops.flatMap((data, i) => [{ type: 'text', text: `Image ${i + 2}: a real section of the site, 1440px wide.` }, image(data)]),
  ];
}

/** The measured facts about the site: the same blocks the SKILL.md prompt uses, without its instructions. */
function siteEvidence(input: GenerationInput): string {
  const data = promptSafeData(input.extractedData);
  const css = input.sourceCSS.join('\n');
  const full = buildUserPrompt(css, data, input.detectedPatterns, input.htmlStructure, buildCanonicalTokenBlock(css, data));
  return full.replace(/^Analyze this website[^\n]*\n/, '').replace(/\nNow generate the complete SKILL\.md[\s\S]*$/, '');
}

export type KitPhase = 'foundation' | 'guide';

/**
 * Build the design kit in two calls: the stylesheet and its gallery first, then the
 * section templates and the guide, which must only use what the stylesheet defines.
 * `onChunk` receives the raw text as it is written, for the live view.
 * `onPhase` is told when each of the two calls starts.
 */
export async function generateKit(
  input: GenerationInput,
  onChunk: (text: string) => void,
  onPhase?: (phase: KitPhase) => void,
): Promise<DesignKit> {
  const model = input.model === 'opus' ? 'opus' : 'sonnet';
  const images = siteImages(input.screenshots);
  const evidence: Block = { type: 'text', text: `<site_evidence>\n${siteEvidence(input)}\n</site_evidence>` };

  const run = async (system: string, task: string): Promise<Record<string, string>> => {
    let raw = '';
    for await (const chunk of streamFromAnthropic(model, system, [...images, evidence, { type: 'text', text: task }], KIT_MAX_TOKENS, FILES_OUTPUT_NOTE)) {
      raw += chunk;
      onChunk(chunk);
    }
    return sanitizeKitFiles(parseKitFiles(raw), stripActiveContent);
  };

  let started = Date.now();
  onPhase?.('foundation');
  const foundation = await run(KIT_FOUNDATION_SYSTEM, KIT_FOUNDATION_TASK);
  klog(`foundation (${model}): ${Object.keys(foundation).join(', ') || 'nothing usable'} in ${Math.round((Date.now() - started) / 1000)}s`);
  if (!foundation['kit.css']) throw new Error('The AI did not return a stylesheet for the design kit. Try again.');

  onChunk('\n\n');
  onPhase?.('guide');
  started = Date.now();
  const guide = await run(KIT_GUIDE_SYSTEM, kitGuideTask(foundation['kit.css']));
  klog(`guide (${model}): ${Object.keys(guide).length} files in ${Math.round((Date.now() - started) / 1000)}s`);
  if (!guide['SKILL.md']) throw new Error('The AI did not return the SKILL.md for the design kit. Try again.');

  // The second call may not rewrite what the first one produced.
  const files: Record<string, string> = { ...guide, 'kit.css': foundation['kit.css'] };
  if (foundation['components.html']) files['components.html'] = foundation['components.html'];
  return { files, componentsPreview: previewOf(files['components.html'], files['kit.css']) };
}

/** A kit page made self-contained and safe for the sandboxed preview iframe. */
function previewOf(html: string | undefined, css: string): string | null {
  if (!html) return null;
  const doc = extractHtmlDocument(html) ?? `<!doctype html><html><head></head><body>${html}</body></html>`;
  return prepareSampleHtml(inlineKitCss(revealWithoutScripts(doc, css), css));
}

/**
 * The proof page: a new landing page for an unrelated product, built by the fast
 * model from the kit alone. Linted for the AI-made look and repaired before anyone sees it.
 */
export async function generateKitPage(files: KitFiles): Promise<string> {
  const css = files['kit.css'] ?? '';
  const ask = async (system: string, text: string) => collectStream(streamFromAnthropic('sonnet', system, [{ type: 'text', text }], PAGE_MAX_TOKENS, HTML_OUTPUT_NOTE));

  let html = extractHtmlDocument(await ask(kitPageSystem(), kitAsPrompt(files)));
  if (!html) throw new Error('The model did not return an HTML document for the sample.');

  for (let round = 1; round <= PAGE_REPAIR_ROUNDS; round++) {
    const found = lintSlop(html, { allowedColors: [css] });
    if (found.length === 0) break;
    klog(`page lint, round ${round}: ${found.map((f) => f.rule).join(', ')}`);
    const fixed = extractHtmlDocument(await ask(KIT_PAGE_REPAIR_SYSTEM, kitPageRepairTask(found.map((f) => f.detail), html)));
    // A "fix" that throws most of the page away is worse than the finding
    if (fixed && fixed.length > html.length * 0.6) html = fixed;
  }

  // A horizontal rail that is wider than the page must clip, not widen the document
  const safe = prepareSampleHtml(inlineKitCss(revealWithoutScripts(html, css), css), 'html, body { overflow-x: clip; max-width: 100%; }');
  if (!safe) throw new Error('The sample page could not be prepared.');
  return safe;
}
