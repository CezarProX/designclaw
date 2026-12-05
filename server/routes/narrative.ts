import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import { getExtraction, readScreenshotBase64, updateExtraction, VIEWPORTS } from '../utils/localStore.js';
import { getJob } from '../services/jobRunner.js';
import { generateNarrativeMd } from '../services/skillGenerator.js';
import type { ModelChoice, ExtractedDesignData, DetectedPatterns } from '../types.js';

export const narrativeRoute = new Hono();

/**
 * POST /narrative/:id — generate STYLE.md on-demand from a completed extraction.
 * Streams the result via SSE, then caches it in local storage.
 */
narrativeRoute.post('/narrative/:id', async (c) => {
  const extractionId = c.req.param('id');

  // Load extraction data
  const extraction = getExtraction(extractionId);

  if (!extraction) {
    return c.json({ error: 'Extraction not found' }, 404);
  }

  if (extraction.status !== 'done') {
    return c.json({ error: 'Extraction not yet complete' }, 400);
  }

  if (!extraction.extracted_data || !extraction.detected_patterns) {
    return c.json({ error: 'Missing extraction data' }, 400);
  }

  // If already generated, return cached version
  if (extraction.narrative_md) {
    return streamSSE(c, async (stream) => {
      await stream.writeSSE({
        data: JSON.stringify({ step: 'chunk', text: extraction.narrative_md }),
      });
      await stream.writeSSE({
        data: JSON.stringify({ step: 'complete', status: 'done' }),
      });
    });
  }

  // Load screenshots from disk (need base64 for the AI call)
  const screenshotData: Record<string, string> = {};
  for (const viewport of VIEWPORTS) {
    const data = readScreenshotBase64(extractionId, viewport);
    if (data) screenshotData[viewport] = data;
  }

  if (!screenshotData.desktop) {
    return c.json({ error: 'Desktop screenshot not found' }, 400);
  }

  const htmlFallback = {
    skeleton: '',
    classMap: {},
    inlineStyles: [] as readonly string[],
    dataAttributes: [] as readonly string[],
    svgSummary: { count: 0, samples: [] as readonly string[] },
    landmarks: [] as readonly string[],
    sectionOutline: [] as readonly { tag: string; classes: string; heading: string; childCount: number; depth: number }[],
  };

  return streamSSE(c, async (stream) => {
    let fullMd = '';

    try {
      const job = getJob(extractionId);

      const generator = generateNarrativeMd({
        screenshots: {
          desktopHero: screenshotData.desktopHero || screenshotData.desktop,
          desktop: screenshotData.desktop,
          mobile: screenshotData.mobile,
        },
        sourceCSS: extraction.source_css ? [extraction.source_css] : [],
        sourceCSSIsFiltered: true,
        extractedData: extraction.extracted_data as ExtractedDesignData,
        detectedPatterns: extraction.detected_patterns as DetectedPatterns,
        htmlStructure: job?.htmlStructure ?? htmlFallback,
        model: extraction.model as ModelChoice,
      });

      for await (const chunk of generator) {
        fullMd += chunk;
        await stream.writeSSE({
          data: JSON.stringify({ step: 'chunk', text: chunk }),
        });
      }

      // Check if the generation looks complete (has multiple sections)
      const sectionCount = (fullMd.match(/^## /gm) || []).length;
      const looksComplete = sectionCount >= 5 && fullMd.length > 2000;

      if (!looksComplete && fullMd.length > 0) {
        console.warn(`[narrative] Possibly truncated: ${sectionCount} sections, ${fullMd.length} chars`);
      }

      // Cache locally (only if it looks complete)
      if (looksComplete) {
        updateExtraction(extractionId, { narrative_md: fullMd });
      }

      await stream.writeSSE({
        data: JSON.stringify({ step: 'complete', status: 'done' }),
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Generation failed';
      console.error(`[narrative] Error after ${fullMd.length} chars: ${message}`);

      // If we got partial content, still send complete so the user can see what was generated
      if (fullMd.length > 500) {
        await stream.writeSSE({
          data: JSON.stringify({ step: 'chunk', text: '\n\n---\n\n*Generation was interrupted. Click "Re-extract" to try again.*' }),
        });
        await stream.writeSSE({
          data: JSON.stringify({ step: 'complete', status: 'done' }),
        });
      } else {
        await stream.writeSSE({
          data: JSON.stringify({ step: 'error', message }),
        });
      }
    }
  });
});
