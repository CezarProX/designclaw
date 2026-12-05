import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import { regenerateSection } from '../services/skillGenerator.js';
import { regenerateRequestSchema } from '../middleware/security.js';
import { addRegeneration, getExtraction } from '../utils/localStore.js';
import type { ExtractedDesignData, DetectedPatterns } from '../types.js';

export const regenerateRoute = new Hono();

regenerateRoute.post('/regenerate', async (c) => {
  const raw = await c.req.json();
  const parseResult = regenerateRequestSchema.safeParse(raw);
  if (!parseResult.success) {
    return c.json({ error: 'Invalid request', details: parseResult.error.flatten().fieldErrors }, 400);
  }

  const { extractionId, section, userContext, model } = parseResult.data;

  // Fetch original extraction data
  const extraction = getExtraction(extractionId);

  if (!extraction || !extraction.extracted_data || !extraction.detected_patterns) {
    return c.json({ error: 'Extraction not found' }, 404);
  }

  return streamSSE(c, async (stream) => {
    try {
      let fullResult = '';

      for await (const chunk of regenerateSection({
        section,
        userContext: userContext ?? undefined,
        extractedData: extraction.extracted_data as ExtractedDesignData,
        sourceCSS: extraction.source_css ?? '',
        detectedPatterns: extraction.detected_patterns as DetectedPatterns,
        model: model ?? 'sonnet',
      })) {
        fullResult += chunk;
        await stream.writeSSE({
          data: JSON.stringify({ step: 'chunk', text: chunk }),
        });
      }

      // Save regeneration to history
      addRegeneration({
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
