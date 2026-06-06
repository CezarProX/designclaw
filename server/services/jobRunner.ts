import { EventEmitter } from 'events';
import type { Page } from 'puppeteer';
import { captureScreenshots, createAnalysisPage } from './crawler.js';
import { extractSourceCSS, fetchCrossOriginCSS } from './sourceExtractor.js';
import { extractComputedStyles } from './computedExtractor.js';
import { extractHtmlStructure } from './htmlExtractor.js';
import { captureFontFiles, buildFontFaceRules } from './fontCapture.js';
import { detectPatterns } from './patternDetector.js';
import { generateSkillMd, generateDesignTagline, generateColorPalette } from './skillGenerator.js';
import { filterRelevantCSS } from '../utils/cssFilter.js';
import { supabase } from '../utils/supabase.js';
import type { ModelChoice, ExtractedDesignData, DetectedPatterns, HtmlStructure, EnrichedPalette } from '../types.js';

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
  skillMd: string;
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
): { classNames: string[]; selectors: string[] } {
  const classNames = [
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
  let analysisPage: Page | null = null;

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
    const { screenshots } = await captureScreenshots(url);

    // Upload screenshots to Supabase Storage
    for (const viewport of ['desktopHero', 'desktop', 'tablet', 'mobile'] as const) {
      const data = screenshots[viewport];
      if (!data) continue;
      const buffer = Buffer.from(data, 'base64');
      const path = `${extractionId}/${viewport}.png`;

      await supabase.storage
        .from('screenshots')
        .upload(path, buffer, { contentType: 'image/png', upsert: true });

      await supabase.from('screenshots').insert({
        extraction_id: extractionId,
        viewport,
        storage_path: path,
        width: viewport === 'mobile' ? 390 : viewport === 'tablet' ? 768 : 1440,
        height: viewport === 'mobile' ? 844 : viewport === 'tablet' ? 1024 : 900,
      });

      // Store in job memory for live subscribers
      (job.screenshots as Record<string, string | null>)[viewport] = data;

      emit('screenshots', 'progress', { viewport, screenshotData: data });
    }
    updateStep('screenshots', 'done');
    emit('screenshots', 'done');

    // Step 2: Source CSS extraction
    updateStep('source', 'started');
    emit('source', 'started');
    analysisPage = await createAnalysisPage(url);
    const rawCSS = await extractSourceCSS(analysisPage);
    const crossOriginUrls = rawCSS
      .filter((s) => s.startsWith('/* CROSS-ORIGIN:'))
      .map((s) => s.match(/CROSS-ORIGIN: (.+) \*\//)?.[1])
      .filter((u): u is string => Boolean(u));
    const externalCSS = await fetchCrossOriginCSS(crossOriginUrls);
    const allCSS = [
      ...rawCSS.filter((s) => !s.startsWith('/* CROSS-ORIGIN')),
      ...externalCSS,
    ];
    updateStep('source', 'done');
    emit('source', 'done');

    // Step 3: Computed styles + HTML structure (parallel)
    updateStep('computed', 'started');
    emit('computed', 'started');
    const [designData, htmlStructure] = await Promise.all([
      extractComputedStyles(analysisPage),
      extractHtmlStructure(analysisPage),
    ]);

    // Capture font files as base64 data URIs (must happen before page.close)
    try {
      const capturedFonts = await captureFontFiles(analysisPage);
      if (capturedFonts.length > 0) {
        const fontRules = buildFontFaceRules(capturedFonts);
        elog(`Captured ${capturedFonts.length} font files: ${capturedFonts.map((f) => f.family).join(', ')}`);
        // Merge into fontSources — the frontend font loader injects these as a <style> tag
        const mergedFontSources = [...designData.typography.fontSources, ...fontRules];
        (designData as unknown as { typography: { fontSources: string[] } }).typography.fontSources = mergedFontSources;
      }
    } catch (err) {
      elog(`Font capture failed (non-fatal): ${err instanceof Error ? err.message : 'unknown'}`);
    }

    updateStep('computed', 'done');
    emit('computed', 'done');

    await analysisPage.close();
    analysisPage = null;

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

    // Save extraction data to Supabase
    const relevantCSS = filterRelevantCSS(allCSS, buildCssFilterHints(htmlStructure, designData));
    await supabase
      .from('extractions')
      .update({
        extracted_data: designData,
        detected_patterns: patterns,
        source_css: relevantCSS,
        status: 'generating',
      })
      .eq('id', extractionId);

    job.status = 'generating';

    // Step 5: AI generation (streamed)
    const desktopSizeMB = (screenshots.desktop.length * 0.75 / 1024 / 1024).toFixed(2);
    const mobileSizeMB = screenshots.mobile ? (screenshots.mobile.length * 0.75 / 1024 / 1024).toFixed(2) : '0';
    const cssSizeKB = (relevantCSS.length / 1024).toFixed(1);
    elog(`Payload: desktop=${desktopSizeMB}MB mobile=${mobileSizeMB}MB css=${cssSizeKB}KB html_skeleton=${(htmlStructure.skeleton.length / 1024).toFixed(1)}KB`);

    updateStep('generation', 'started');
    emit('generation', 'started');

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

    const skillMdPromise = (async () => {
      for await (const chunk of generateSkillMd({
        screenshots: {
          desktopHero: screenshots.desktopHero,
          desktop: screenshots.desktop,
          mobile: screenshots.mobile,
        },
        sourceCSS: [relevantCSS],
        sourceCSSIsFiltered: true,
        extractedData: designData,
        detectedPatterns: patterns,
        htmlStructure,
        model,
      })) {
        job.skillMd += chunk;
        job.emitter.emit('event', { step: 'chunk', text: chunk });
      }
    })();

    await Promise.all([skillMdPromise, taglinePromise, colorPalettePromise]);

    updateStep('generation', 'done');
    emit('generation', 'done');

    // Save completed extraction
    await supabase
      .from('extractions')
      .update({
        skill_md: job.skillMd,
        design_tagline: job.designTagline,
        design_description: job.designDescription,
        enriched_palette: job.enrichedPalette,
        status: 'done',
        completed_at: new Date().toISOString(),
      })
      .eq('id', extractionId);

    job.status = 'done';
    emit('complete', 'done', { extractionId });

    scheduleCleanup(extractionId);

  } catch (error: unknown) {
    if (analysisPage) {
      await analysisPage.close().catch(() => undefined);
    }

    const message = error instanceof Error ? error.message : 'Unknown error';
    const stack = error instanceof Error ? error.stack : '';
    elog(`ERROR: ${message}`);
    if (stack) elog(`Stack: ${stack}`);

    job.status = 'error';
    job.error = message;
    emit('error', 'error', { message });

    await supabase
      .from('extractions')
      .update({ status: 'error', error: message })
      .eq('id', extractionId);

    scheduleCleanup(extractionId);
  }
}
