import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import { regenerateSection } from '../services/skillGenerator.js';
import { supabase } from '../utils/supabase.js';
import { authMiddleware } from '../middleware/auth.js';
import { generationLimiter } from '../middleware/rateLimit.js';
import { regenerateRequestSchema } from '../middleware/security.js';

export const regenerateRoute = new Hono();

regenerateRoute.post('/regenerate', authMiddleware, generationLimiter, async (c) => {
  const userId = c.get('userId' as never) as string;

  const raw = await c.req.json();
  const parseResult = regenerateRequestSchema.safeParse(raw);
  if (!parseResult.success) {
    return c.json({ error: 'Invalid request', details: parseResult.error.flatten().fieldErrors }, 400);
  }

  const { extractionId, section, userContext, model } = parseResult.data;

  // Fetch original extraction data
  const { data: extraction, error: dbError } = await supabase
    .from('extractions')
    .select('id, user_id, extracted_data, source_css, detected_patterns')
    .eq('id', extractionId)
    .single();

  if (dbError || !extraction) {
    return c.json({ error: 'Extraction not found' }, 404);
  }

  // Ownership check
  if (extraction.user_id !== userId) {
    return c.json({ error: 'Forbidden' }, 403);
  }

  return streamSSE(c, async (stream) => {
    try {
      let fullResult = '';

      for await (const chunk of regenerateSection({
        section,
        userContext: userContext ?? undefined,
        extractedData: extraction.extracted_data,
        sourceCSS: extraction.source_css,
        detectedPatterns: extraction.detected_patterns,
        model: model ?? 'sonnet',
      })) {
        fullResult += chunk;
        await stream.writeSSE({
          data: JSON.stringify({ step: 'chunk', text: chunk }),
        });
      }

      // Save regeneration to history
      await supabase.from('regenerations').insert({
        extraction_id: extractionId,
        section,
        user_context: userContext || null,
        result: fullResult,
        model: model ?? 'sonnet',
      });

      await stream.writeSSE({
        data: JSON.stringify({ step: 'done' }),
      });

    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Regeneration failed';
      await stream.writeSSE({
        data: JSON.stringify({ step: 'error', message: 'Regeneration failed. Please try again.' }),
      });
      console.error(`[regenerate] Error: ${message}`);
    }
  });
});
