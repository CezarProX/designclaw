import { Hono } from 'hono';
import { supabase } from '../utils/supabase.js';
import { authMiddleware, type AuthUser } from '../middleware/auth.js';
import { paginationSchema } from '../middleware/security.js';

export const historyRoute = new Hono();

// All history routes require auth
historyRoute.use('/*', authMiddleware);

// List extractions (paginated, filtered by user)
historyRoute.get('/history', async (c) => {
  const user = c.get('user') as AuthUser;

  const parseResult = paginationSchema.safeParse({
    page: c.req.query('page'),
    limit: c.req.query('limit'),
    search: c.req.query('search'),
  });

  if (!parseResult.success) {
    return c.json({ error: 'Invalid pagination parameters' }, 400);
  }

  const { page, limit, search } = parseResult.data;
  const offset = (page - 1) * limit;

  let query = supabase
    .from('extractions')
    .select('id, url, domain, model, status, created_at, completed_at', { count: 'exact' })
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (search) {
    query = query.ilike('domain', `%${search}%`);
  }

  const { data, error, count } = await query;

  if (error) {
    console.error('[history] DB error:', error.message);
    return c.json({ error: 'An internal error occurred.' }, 500);
  }

  // Get thumbnail URLs for each extraction
  const extractionsWithThumbnails = await Promise.all(
    (data || []).map(async (extraction) => {
      const { data: screenshots } = await supabase
        .from('screenshots')
        .select('storage_path, viewport')
        .eq('extraction_id', extraction.id)
        .eq('viewport', 'desktop')
        .limit(1);

      let thumbnailUrl: string | null = null;
      if (screenshots?.[0]) {
        const { data: urlData } = supabase.storage
          .from('screenshots')
          .getPublicUrl(screenshots[0].storage_path);
        thumbnailUrl = urlData.publicUrl;
      }

      return { ...extraction, thumbnailUrl };
    })
  );

  return c.json({
    data: extractionsWithThumbnails,
    meta: {
      total: count || 0,
      page,
      limit,
      totalPages: Math.ceil((count || 0) / limit),
    },
  });
});

// Get single extraction detail (ownership check)
historyRoute.get('/history/:id', async (c) => {
  const id = c.req.param('id');
  const user = c.get('user') as AuthUser;

  const { data: extraction, error } = await supabase
    .from('extractions')
    .select('*')
    .eq('id', id)
    .single();

  if (error || !extraction) {
    return c.json({ error: 'Extraction not found' }, 404);
  }

  // Ownership check
  if (extraction.user_id !== user.id && user.role !== 'admin') {
    return c.json({ error: 'Extraction not found' }, 404);
  }

  // Get screenshots with public URLs
  const { data: screenshots } = await supabase
    .from('screenshots')
    .select('*')
    .eq('extraction_id', id);

  const screenshotsWithUrls = (screenshots || []).map((s) => {
    const { data: urlData } = supabase.storage
      .from('screenshots')
      .getPublicUrl(s.storage_path);
    return { ...s, publicUrl: urlData.publicUrl };
  });

  // Get regeneration history
  const { data: regenerations } = await supabase
    .from('regenerations')
    .select('*')
    .eq('extraction_id', id)
    .order('created_at', { ascending: false });

  return c.json({
    ...extraction,
    screenshots: screenshotsWithUrls,
    regenerations: regenerations || [],
  });
});

// Delete extraction (ownership check)
historyRoute.delete('/history/:id', async (c) => {
  const id = c.req.param('id');
  const user = c.get('user') as AuthUser;

  // Verify ownership
  const { data: extraction } = await supabase
    .from('extractions')
    .select('id, user_id')
    .eq('id', id)
    .single();

  if (!extraction) {
    return c.json({ error: 'Extraction not found' }, 404);
  }

  if (extraction.user_id !== user.id && user.role !== 'admin') {
    return c.json({ error: 'Extraction not found' }, 404);
  }

  // Get screenshots to delete from storage
  const { data: screenshots } = await supabase
    .from('screenshots')
    .select('storage_path')
    .eq('extraction_id', id);

  if (screenshots?.length) {
    const paths = screenshots.map((s) => s.storage_path);
    await supabase.storage.from('screenshots').remove(paths);
  }

  // Delete extraction (cascades to screenshots and regenerations)
  const { error } = await supabase
    .from('extractions')
    .delete()
    .eq('id', id);

  if (error) {
    console.error('[history] Delete error:', error.message);
    return c.json({ error: 'Failed to delete extraction.' }, 500);
  }

  return c.json({ success: true });
});
