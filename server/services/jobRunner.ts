import { EventEmitter } from 'events';
import { crawlSite } from './crawler.js';
import { collectStylesheets } from './sourceExtractor.js';
import { extractComputedStyles } from './computedExtractor.js';
import { extractHtmlStructure } from './htmlExtractor.js';
import { captureFontFiles, buildFontFaceRules } from './fontCapture.js';
import { detectPatterns } from './patternDetector.js';
import { planFonts } from './fontMatcher.js';
import type { FontSubstitute } from '../utils/fontMatch.js';
import { generateDesignTagline, generateColorPalette } from './skillGenerator.js';
import { generateKit, type KitPhase } from './kitGenerator.js';
import { filterRelevantCSS } from '../utils/cssFilter.js';
import { saveScreenshot, updateExtraction } from '../utils/localStore.js';
import type { ModelChoice, ExtractedDesignData, DetectedPatterns, HtmlStructure, EnrichedPalette, DesignKit } from '../types.js';

// ── Types ──

type StepName = 'screenshots' | 'source' | 'computed' | 'patterns' | 'generation';
type StepStatus = 'pending' | 'started' | 'done' | 'error';

interface StepProgress {
  readonly status: StepStatus;
  readonly startedAt?: string;
  readonly completedAt?: string;
}

interface JobProgress {
  readonly steps: Record<StepName, StepProgress>;
  readonly currentStep: StepName | null;
}

interface JobState {
  readonly extractionId: string;
  readonly url: string;
  readonly domain: string;
  readonly model: ModelChoice;
  readonly emitter: EventEmitter;
  readonly progress: JobProgress;
  readonly screenshots: {
    desktopHero: string | null;
    desktop: string | null;
    tablet: string | null;
    mobile: string | null;
  };
  readonly extractedData: ExtractedDesignData | null;
  readonly detectedPatterns: DetectedPatterns | null;
  readonly htmlStructure: HtmlStructure | null;
  /** Raw text of the kit while it is being written (the live view). */
  skillMd: string;
  /** Which of the two kit calls is running (replayed to clients that reconnect). */
  kitPhase: KitPhase | null;
  kit: DesignKit | null;
  designTagline: string | null;
  designDescription: string | null;
  enrichedPalette: EnrichedPalette | null;
  status: 'extracting' | 'generating' | 'done' | 'error';
  error: string | null;
}

// ── In-memory job store ──

const activeJobs = new Map<string, JobState>();

// Clean up completed jobs after 10 minutes to prevent memory leaks
const JOB_TTL_MS = 10 * 60 * 1000;

function buildCssFilterHints(
  htmlStructure: HtmlStructure,
  designData: ExtractedDesignData,
  usedClasses: readonly string[],
): { classNames: string[]; selectors: string[] } {
  const classNames = [
    ...usedClasses,
    ...Object.values(htmlStructure.classMap).flat(),
    ...htmlStructure.sectionOutline.flatMap((section) => section.classes.split(/\s+/).filter(Boolean)),
  ];

  const selectors = [
    ...designData.components.buttons.map((button) => button.selector),
    ...designData.components.cards.map((card) => card.selector),
    ...designData.components.inputs.map((input) => input.selector),
    ...designData.components.badges.map((badge) => badge.selector),
    ...designData.layout.gridPatterns.map((grid) => grid.selector),
  ];

  return { classNames, selectors };
}

function scheduleCleanup(extractionId: string): void {
  setTimeout(() => {
    const job = activeJobs.get(extractionId);
    if (job && (job.status === 'done' || job.status === 'error')) {
      job.emitter.removeAllListeners();
      activeJobs.delete(extractionId);
    }
  }, JOB_TTL_MS);
}

// ── Public API ──

export function getJob(extractionId: string): JobState | undefined {
  return activeJobs.get(extractionId);
}

export function startExtractionJob(
  extractionId: string,
  url: string,
  domain: string,
  model: ModelChoice,
): JobState {
  const emitter = new EventEmitter();
  emitter.setMaxListeners(20); // allow multiple SSE subscribers

  const initialProgress: JobProgress = {
    steps: {
      screenshots: { status: 'pending' },
      source: { status: 'pending' },
      computed: { status: 'pending' },
      patterns: { status: 'pending' },
      generation: { status: 'pending' },
    },
    currentStep: null,
  };

  const job: JobState = {
    extractionId,
    url,
    domain,
    model,
    emitter,
    progress: initialProgress,
    screenshots: { desktopHero: null, desktop: null, tablet: null, mobile: null },
    extractedData: null,
    detectedPatterns: null,
    htmlStructure: null,
    skillMd: '',
    kitPhase: null,
    kit: null,
    designTagline: null,
    designDescription: null,
    enrichedPalette: null,
    status: 'extracting',
    error: null,
  };

  activeJobs.set(extractionId, job);

  // Fire and forget - pipeline runs independently of any SSE connection
  runPipeline(job).catch((err) => {
    console.error(`[jobRunner] Unhandled pipeline error for ${extractionId}:`, err);
  });

  return job;
}

// ── Pipeline execution ──

async function runPipeline(job: JobState): Promise<void> {
  const { extractionId, url, model } = job;
  const elog = (msg: string) => console.log(`[${new Date().toISOString()}] [job:${extractionId.slice(0, 8)}] ${msg}`);

  const emit = (step: string, status: string, data?: Record<string, unknown>) => {
    elog(`${step} -> ${status}`);
    job.emitter.emit('event', { step, status, ...data });
  };

  const updateStep = (step: StepName, status: StepStatus) => {
    const now = new Date().toISOString();
    const existing = job.progress.steps[step];
    (job.progress as { steps: Record<StepName, StepProgress> }).steps[step] = {
      ...existing,
      status,
      ...(status === 'started' ? { startedAt: now } : {}),
      ...(status === 'done' ? { completedAt: now } : {}),
    };
    if (status === 'started') {
      (job.progress as { currentStep: StepName | null }).currentStep = step;
    }
  };

  try {
    // Step 1: Screenshots
    updateStep('screenshots', 'started');
    emit('screenshots', 'started');
    // One page load. Styles and DOM are read inside the crawl, after scrolling
    // and before the screenshots force every element visible.
    const crawl = await crawlSite(url, async (page, stylesheets) => {
      const collected = await collectStylesheets(page, stylesheets);
      const [data, html] = await Promise.all([
        extractComputedStyles(page),
        extractHtmlStructure(page),
      ]);
      let fontRules: string[] = [];
      try {
        const capturedFonts = await captureFontFiles(page);
        if (capturedFonts.length > 0) {
          fontRules = buildFontFaceRules(capturedFonts);
          elog(`Captured ${capturedFonts.length} font files: ${capturedFonts.map((f) => f.family).join(', ')}`);
        }
      } catch (err) {
        elog(`Font capture failed (non-fatal): ${err instanceof Error ? err.message : 'unknown'}`);
      }
      // Which free font can stand in for each of the site's fonts (measured while
      // the site's own fonts are still loaded in this page)
      let substitutes: FontSubstitute[] = [];
      try {
        substitutes = await planFonts(page, data);
        if (substitutes.length > 0) elog(`Fonts: ${substitutes.map((s) => (s.onGoogleFonts ? `${s.family} (Google Fonts)` : `${s.original} → ${s.family}`)).join(', ')}`);
      } catch (err) {
        elog(`Font matching failed (non-fatal): ${err instanceof Error ? err.message : 'unknown'}`);
      }
      return { ...collected, data, html, fontRules, substitutes };
    });
    const { screenshots, aiImages, sections } = crawl;
    const { sheets: allCSS, usedClasses, html: htmlStructure, fontRules } = crawl.analysis;
    // The frontend font loader injects fontSources as a <style> tag; blueprints
    // travel with the extraction so stored runs can reuse them.
    const designData: ExtractedDesignData = {
      ...crawl.analysis.data,
      typography: {
        ...crawl.analysis.data.typography,
        fontSources: [...crawl.analysis.data.typography.fontSources, ...fontRules],
        substitutes: crawl.analysis.substitutes,
      },
      composition: { sections },
    };

    // Save screenshots to local storage
    for (const viewport of ['desktopHero', 'desktop', 'tablet', 'mobile'] as const) {
      const data = screenshots[viewport];
      if (!data) continue;
      saveScreenshot(extractionId, viewport, data);

      // Store in job memory for live subscribers
      (job.screenshots as Record<string, string | null>)[viewport] = data;

      emit('screenshots', 'progress', { viewport, screenshotData: data });
    }
    updateStep('screenshots', 'done');
    emit('screenshots', 'done');

    // Steps 2-3 ran inside the crawl; report them so the progress UI advances.
    for (const step of ['source', 'computed'] as const) {
      updateStep(step, 'started');
      emit(step, 'started');
      updateStep(step, 'done');
      emit(step, 'done');
    }

    // Step 4: Pattern detection
    updateStep('patterns', 'started');
    emit('patterns', 'started');
    const patterns = detectPatterns(designData);
    updateStep('patterns', 'done');
    emit('patterns', 'done');

    // Store extracted data in job memory
    (job as { extractedData: ExtractedDesignData | null }).extractedData = designData;
    (job as { detectedPatterns: DetectedPatterns | null }).detectedPatterns = patterns;
    (job as { htmlStructure: HtmlStructure | null }).htmlStructure = htmlStructure;

    emit('data', 'done', {
      extractedData: designData,
      detectedPatterns: patterns,
    });

    // Save extraction data locally
    const relevantCSS = filterRelevantCSS(allCSS, buildCssFilterHints(htmlStructure, designData, usedClasses));
    updateExtraction(extractionId, {
      extracted_data: designData,
      detected_patterns: patterns,
      source_css: relevantCSS,
      status: 'generating',
    });

    job.status = 'generating';

    // Step 5: AI generation (streamed)
    const desktopSizeMB = (screenshots.desktop.length * 0.75 / 1024 / 1024).toFixed(2);
    const mobileSizeMB = screenshots.mobile ? (screenshots.mobile.length * 0.75 / 1024 / 1024).toFixed(2) : '0';
    elog(`AI images: ${aiImages.sectionCrops.length} section crops, ${aiImages.desktopTiles.length} tiles, mobile top=${aiImages.mobileTop ? 'yes' : 'no'}; ${sections.length} blueprints`);
    const cssSizeKB = (relevantCSS.length / 1024).toFixed(1);
    elog(`Payload: desktop=${desktopSizeMB}MB mobile=${mobileSizeMB}MB css=${cssSizeKB}KB html_skeleton=${(htmlStructure.skeleton.length / 1024).toFixed(1)}KB`);

    updateStep('generation', 'started');
    emit('generation', 'started', { startedAt: job.progress.steps.generation.startedAt });

    // Run SKILL.md generation and design tagline generation in parallel
    const taglinePromise = generateDesignTagline({
      screenshots: { desktopHero: screenshots.desktopHero, desktop: screenshots.desktop },
      extractedData: designData,
      detectedPatterns: patterns,
    }).then((result) => {
      job.designTagline = result.tagline;
      job.designDescription = result.description;
      elog(`Tagline generated: "${result.tagline}"`);
      emit('tagline', 'done', { tagline: result.tagline, description: result.description });
    }).catch((err) => {
      elog(`Tagline generation failed (non-fatal): ${err instanceof Error ? err.message : 'unknown'}`);
    });

    const colorPalettePromise = generateColorPalette({
      screenshots: { desktopHero: screenshots.desktopHero },
      extractedData: designData,
      detectedPatterns: patterns,
    }).then((palette) => {
      job.enrichedPalette = palette;
      elog(`Color palette generated: ${palette.brand.length} brand, ${palette.accent.length} accent, ${palette.neutrals.length} neutrals`);
      emit('colorPalette', 'done', { enrichedPalette: palette });
    }).catch((err) => {
      elog(`Color palette generation failed (non-fatal): ${err instanceof Error ? err.message : 'unknown'}`);
    });

    // The output is a design kit (SKILL.md + kit.css + gallery + section templates).
    const kitPromise = generateKit({
      screenshots: {
        desktopHero: screenshots.desktopHero,
        desktop: screenshots.desktop,
        mobile: screenshots.mobile,
        desktopTiles: aiImages.desktopTiles,
        sectionCrops: aiImages.sectionCrops,
        mobileTop: aiImages.mobileTop ?? undefined,
      },
      sourceCSS: [relevantCSS],
      sourceCSSIsFiltered: true,
      extractedData: designData,
      detectedPatterns: patterns,
      htmlStructure,
      model,
    }, (chunk) => {
      job.skillMd += chunk;
      job.emitter.emit('event', { step: 'chunk', text: chunk });
    }, (phase) => {
      job.kitPhase = phase;
      emit('kitPhase', 'started', { phase });
    }).then((kit) => {
      job.kit = kit;
      elog(`Kit generated: ${Object.keys(kit.files).join(', ')}`);
    });

    await Promise.all([kitPromise, taglinePromise, colorPalettePromise]);

    updateStep('generation', 'done');
    emit('generation', 'done');

    // Save completed extraction
    updateExtraction(extractionId, {
      skill_md: job.kit?.files['SKILL.md'] ?? job.skillMd,
      kit: job.kit,
      design_tagline: job.designTagline,
      design_description: job.designDescription,
      enriched_palette: job.enrichedPalette,
      status: 'done',
      completed_at: new Date().toISOString(),
    });

    job.status = 'done';
    emit('complete', 'done', { extractionId });

    scheduleCleanup(extractionId);

  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    const stack = error instanceof Error ? error.stack : '';
    elog(`ERROR: ${message}`);
    if (stack) elog(`Stack: ${stack}`);

    job.status = 'error';
    job.error = message;
    emit('error', 'error', { message });

    try {
      updateExtraction(extractionId, { status: 'error', error: message });
    } catch (storeErr) {
      elog(`Failed to record error: ${storeErr instanceof Error ? storeErr.message : 'unknown'}`);
    }

    scheduleCleanup(extractionId);
  }
}
