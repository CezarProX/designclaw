import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import { supabase } from '../utils/supabase.js';
import { startExtractionJob, getJob } from '../services/jobRunner.js';
import { authMiddleware, type AuthUser } from '../middleware/auth.js';
import { extractRequestSchema, validateUrlSafety } from '../middleware/security.js';
import { extractionLimiter } from '../middleware/rateLimit.js';

export const extractRoute = new Hono();

// ── POST /extract — start a background extraction, return extractionId ──
extractRoute.post('/extract', authMiddleware, extractionLimiter, async (c) => {
  const user = c.get('user') as AuthUser;

  // Validate request body with Zod
  const parseResult = extractRequestSchema.safeParse(await c.req.json());
  if (!parseResult.success) {
    return c.json({ error: parseResult.error.errors[0]?.message ?? 'Invalid request' }, 400);
  }

  const { url, model } = parseResult.data;

  // SSRF protection
  const urlCheck = await validateUrlSafety(url);
  if (!urlCheck.valid) {
    return c.json({ error: urlCheck.error }, 400);
  }

  const domain = new URL(url).hostname.replace(/^www\./, '');

  // Create extraction record in Supabase (with user_id)
  const { data: extraction, error: dbError } = await supabase
    .from('extractions')
    .insert({ url, domain, model, status: 'extracting', user_id: user.id })
    .select('id')
    .single();

  if (dbError || !extraction) {
    console.error('[extract] DB error:', dbError?.message);
    return c.json({ error: 'Failed to create extraction. Please try again.' }, 500);
  }

  // Start background job — runs independently of this request
  startExtractionJob(extraction.id, url, domain, model);

  return c.json({ extractionId: extraction.id });
});

// ── GET /extract/:id/stream — SSE endpoint, works for live + reconnection ──
extractRoute.get('/extract/:id/stream', authMiddleware, async (c) => {
  const extractionId = c.req.param('id');
  const user = c.get('user') as AuthUser;

  // Check if extraction exists in DB and belongs to this user (or user is admin)
  const { data: extraction, error } = await supabase
    .from('extractions')
    .select('id, url, domain, model, status, extracted_data, detected_patterns, skill_md, design_tagline, design_description, enriched_palette, error, user_id')
    .eq('id', extractionId)
    .single();

  if (error || !extraction) {
    return c.json({ error: 'Extraction not found' }, 404);
  }

  if (extraction.user_id !== user.id && user.role !== 'admin') {
    return c.json({ error: 'Extraction not found' }, 404);
  }

  return streamSSE(c, async (stream) => {
    const send = async (step: string, status: string, data?: Record<string, unknown>) => {
      await stream.writeSSE({
        data: JSON.stringify({ step, status, ...data }),
      });
    };

    // Case 1: Extraction already completed — replay full result
    if (extraction.status === 'done') {
      await replayCompleted(stream, extractionId, extraction);
      return;
    }

    // Case 2: Extraction errored — send error
    if (extraction.status === 'error') {
      await send('error', 'error', { message: extraction.error || 'Unknown error' });
      return;
    }

    // Case 3: Active job in memory — replay progress so far, then subscribe to live events
    const job = getJob(extractionId);

    if (job) {
      // Replay screenshots that have already been captured
      if (job.progress.steps.screenshots.status !== 'pending') {
        await send('screenshots', 'started');

        for (const viewport of ['desktopHero', 'desktop', 'tablet', 'mobile'] as const) {
          const data = job.screenshots[viewport];
          if (data) {
            await send('screenshots', 'progress', { viewport, screenshotData: data });
          }
        }

        if (job.progress.steps.screenshots.status === 'done') {
          await send('screenshots', 'done');
        }
      }

      // Replay completed extraction steps
      for (const step of ['source', 'computed', 'patterns'] as const) {
        const stepState = job.progress.steps[step];
        if (stepState.status === 'started' || stepState.status === 'done') {
          await send(step, 'started');
        }
        if (stepState.status === 'done') {
          await send(step, 'done');
        }
      }

      // Replay extracted data if available
      if (job.extractedData && job.detectedPatterns) {
        await send('data', 'done', {
          extractedData: job.extractedData,
          detectedPatterns: job.detectedPatterns,
        });
      }

      // Replay tagline if available
      if (job.designTagline) {
        await send('tagline', 'done', {
          tagline: job.designTagline,
          description: job.designDescription || '',
        });
      }

      if (job.enrichedPalette) {
        await send('colorPalette', 'done', {
          enrichedPalette: job.enrichedPalette,
        });
      }

      // Replay generation progress
      if (job.progress.steps.generation.status === 'started' || job.progress.steps.generation.status === 'done') {
        await send('generation', 'started');

        // Send accumulated markdown so far as a single chunk
        if (job.skillMd) {
          await stream.writeSSE({
            data: JSON.stringify({ step: 'chunk', text: job.skillMd }),
          });
        }
      }

      if (job.progress.steps.generation.status === 'done') {
        await send('generation', 'done');
        await send('complete', 'done', { extractionId });
        return;
      }

      // Subscribe to live events going forward
      await new Promise<void>((resolve) => {
        const onEvent = async (event: Record<string, unknown>) => {
          try {
            await stream.writeSSE({
              data: JSON.stringify(event),
            });

            // End stream when job completes or errors
            if (event.step === 'complete' || event.step === 'error') {
              job.emitter.off('event', onEvent);
              resolve();
            }
          } catch {
            // Client disconnected — just unsubscribe
            job.emitter.off('event', onEvent);
            resolve();
          }
        };

        job.emitter.on('event', onEvent);

        // If job already finished between our replay and subscribing
        if (job.status === 'done') {
          job.emitter.off('event', onEvent);
          send('complete', 'done', { extractionId }).then(resolve);
        } else if (job.status === 'error') {
          job.emitter.off('event', onEvent);
          send('error', 'error', { message: job.error || 'Unknown error' }).then(resolve);
        }
      });

      return;
    }

    // Case 4: No job in memory but DB says in-progress — stale extraction (server restarted)
    // Mark as error so user can retry
    await supabase
      .from('extractions')
      .update({ status: 'error', error: 'Server restarted during extraction. Please try again.' })
      .eq('id', extractionId);

    await send('error', 'error', { message: 'Server restarted during extraction. Please try again.' });
  });
});

// ── GET /extract/:id/status — lightweight status check for reconnection ──
extractRoute.get('/extract/:id/status', authMiddleware, async (c) => {
  const extractionId = c.req.param('id');
  const user = c.get('user') as AuthUser;

  const { data: extraction, error } = await supabase
    .from('extractions')
    .select('id, url, domain, model, status, user_id')
    .eq('id', extractionId)
    .single();

  if (error || !extraction) {
    return c.json({ error: 'Extraction not found' }, 404);
  }

  if (extraction.user_id !== user.id && user.role !== 'admin') {
    return c.json({ error: 'Extraction not found' }, 404);
  }

  // Check in-memory job first (most accurate for active jobs)
  const job = getJob(extractionId);
  if (job) {
    return c.json({
      extractionId,
      status: job.status,
      url: job.url,
      domain: job.domain,
      model: job.model,
      currentStep: job.progress.currentStep,
      steps: job.progress.steps,
    });
  }

  return c.json({
    extractionId: extraction.id,
    status: extraction.status,
    url: extraction.url,
    domain: extraction.domain,
    model: extraction.model,
  });
});

// ── Helper: replay a completed extraction from DB ──
async function replayCompleted(
  stream: { writeSSE: (data: { data: string }) => Promise<void> },
  extractionId: string,
  extraction: {
    extracted_data: unknown;
    detected_patterns: unknown;
    skill_md: string | null;
    design_tagline: string | null;
    design_description: string | null;
    enriched_palette: unknown;
  },
): Promise<void> {
  const send = async (step: string, status: string, data?: Record<string, unknown>) => {
    await stream.writeSSE({
      data: JSON.stringify({ step, status, ...data }),
    });
  };

  // Get screenshot URLs from storage
  const { data: screenshots } = await supabase
    .from('screenshots')
    .select('viewport, storage_path')
    .eq('extraction_id', extractionId);

  // Send screenshots as done (with public URLs instead of base64)
  await send('screenshots', 'started');
  for (const s of screenshots || []) {
    const { data: urlData } = supabase.storage
      .from('screenshots')
      .getPublicUrl(s.storage_path);

    await send('screenshots', 'progress', {
      viewport: s.viewport,
      screenshotUrl: urlData.publicUrl,
    });
  }
  await send('screenshots', 'done');

  // Mark extraction steps as done
  await send('source', 'started');
  await send('source', 'done');
  await send('computed', 'started');
  await send('computed', 'done');
  await send('patterns', 'started');
  await send('patterns', 'done');

  // Send extracted data
  if (extraction.extracted_data && extraction.detected_patterns) {
    await send('data', 'done', {
      extractedData: extraction.extracted_data,
      detectedPatterns: extraction.detected_patterns,
    });
  }

  // Send tagline if available
  if (extraction.design_tagline) {
    await send('tagline', 'done', {
      tagline: extraction.design_tagline,
      description: extraction.design_description || '',
    });
  }

  if (extraction.enriched_palette) {
    await send('colorPalette', 'done', {
      enrichedPalette: extraction.enriched_palette,
    });
  }

  // Send full markdown
  await send('generation', 'started');
  if (extraction.skill_md) {
    await stream.writeSSE({
      data: JSON.stringify({ step: 'chunk', text: extraction.skill_md }),
    });
  }
  await send('generation', 'done');

  await send('complete', 'done', { extractionId });
}
