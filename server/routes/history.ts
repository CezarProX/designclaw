import { Hono } from 'hono';
import { readFileSync } from 'node:fs';
import { paginationSchema } from '../middleware/security.js';
import {
  deleteExtraction,
  getExtraction,
  listExtractions,
  listRegenerations,
  listScreenshots,
  screenshotPath,
  screenshotUrl,
} from '../utils/localStore.js';

export const historyRoute = new Hono();

// List extractions (paginated, newest first)
historyRoute.get('/history', (c) => {
  const parseResult = paginationSchema.safeParse({
    page: c.req.query('page'),
    limit: c.req.query('limit'),
    search: c.req.query('search'),
  });

  if (!parseResult.success) {
    return c.json({ error: 'Invalid pagination parameters' }, 400);
  }

  const { page, limit, search } = parseResult.data;
  const { data, total } = listExtractions({ page, limit, search });

  // Thumbnails use the first-screen capture: the full-page one is ~1440x9000 px,
  // and decoding a grid of those is what made the landing page stutter on load.
  const thumbnailOf = (id: string): string | null => {
    if (screenshotPath(id, 'desktopHero')) return screenshotUrl(id, 'desktopHero');
    if (screenshotPath(id, 'desktop')) return screenshotUrl(id, 'desktop');
    return null;
  };
  const withThumbnails = data.map((extraction) => ({
    ...extraction,
    thumbnailUrl: thumbnailOf(extraction.id),
  }));

  return c.json({
    data: withThumbnails,
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
  });
});

// Get single extraction detail
historyRoute.get('/history/:id', (c) => {
  const id = c.req.param('id');
  const extraction = getExtraction(id);

  if (!extraction) {
    return c.json({ error: 'Extraction not found' }, 404);
  }

  const screenshots = listScreenshots(id).map((viewport) => ({
    id: `${id}-${viewport}`,
    extraction_id: id,
    viewport,
    storage_path: `${id}/${viewport}.png`,
    width: viewport === 'mobile' ? 390 : viewport === 'tablet' ? 768 : 1440,
    height: viewport === 'mobile' ? 844 : viewport === 'tablet' ? 1024 : 900,
    created_at: extraction.created_at,
    publicUrl: screenshotUrl(id, viewport),
  }));

  return c.json({
    ...extraction,
    screenshots,
    regenerations: listRegenerations(id),
  });
});

// Delete extraction (record + screenshots)
historyRoute.delete('/history/:id', (c) => {
  const deleted = deleteExtraction(c.req.param('id'));
  if (!deleted) {
    return c.json({ error: 'Extraction not found' }, 404);
  }
  return c.json({ success: true });
});

// Serve a stored screenshot
historyRoute.get('/screenshots/:id/:viewport', (c) => {
  const path = screenshotPath(c.req.param('id'), c.req.param('viewport'));
  if (!path) {
    return c.json({ error: 'Screenshot not found' }, 404);
  }
  return c.body(readFileSync(path), 200, {
    'Content-Type': 'image/png',
    'Cache-Control': 'private, max-age=31536000, immutable',
  });
});
