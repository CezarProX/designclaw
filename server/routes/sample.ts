import { Hono } from 'hono';
import { getExtraction, updateExtraction } from '../utils/localStore.js';
import { generateSampleHtml } from '../services/skillGenerator.js';
import type { ExtractedDesignData } from '../types.js';

export const sampleRoute = new Hono();

/** One generation per extraction at a time, however many tabs ask. */
const inFlight = new Map<string, Promise<string>>();

/**
 * POST /sample/:id — build (or rebuild with { regenerate: true }) the proof
 * sample for a finished extraction: a new page written from its SKILL.md alone.
 */
sampleRoute.post('/sample/:id', async (c) => {
  const id = c.req.param('id');
  const extraction = getExtraction(id);
  if (!extraction) return c.json({ error: 'Extraction not found' }, 404);
  if (extraction.status !== 'done' || !extraction.skill_md?.trim()) {
    return c.json({ error: 'The SKILL.md is not ready yet' }, 400);
  }

  const body = (await c.req.json().catch(() => ({}))) as { regenerate?: unknown };
  if (extraction.sample_html && body.regenerate !== true) {
    return c.json({ html: extraction.sample_html, cached: true });
  }

  let job = inFlight.get(id);
  if (!job) {
    const data = extraction.extracted_data as ExtractedDesignData | null;
    job = generateSampleHtml({
      skillMd: extraction.skill_md,
      fontSources: data?.typography?.fontSources ?? [],
    }).finally(() => inFlight.delete(id));
    inFlight.set(id, job);
  }

  try {
    const html = await job;
    updateExtraction(id, { sample_html: html });
    return c.json({ html, cached: false });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Sample generation failed';
    console.error(`[sample] ${id}: ${message}`);
    return c.json({ error: message }, 502);
  }
});
