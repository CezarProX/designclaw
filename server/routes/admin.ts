import { Hono } from 'hono';
import { supabase } from '../utils/supabase.js';
import { authMiddleware, adminMiddleware } from '../middleware/auth.js';
import { paginationSchema } from '../middleware/security.js';

export const adminRoute = new Hono();

// All admin routes require auth + admin role
adminRoute.use('/admin/*', authMiddleware, adminMiddleware);

// ── GET /admin/stats — aggregate dashboard stats ──
adminRoute.get('/admin/stats', async (c) => {
  try {
    const [
      usersResult,
      extractionsResult,
      recentExtractionsResult,
      todayExtractionsResult,
      errorResult,
      doneResult,
    ] = await Promise.all([
      supabase.from('profiles').select('id', { count: 'exact', head: true }),
      supabase.from('extractions').select('id', { count: 'exact', head: true }),
      supabase
        .from('extractions')
        .select('id', { count: 'exact', head: true })
        .gte('created_at', new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()),
      supabase
        .from('extractions')
        .select('id', { count: 'exact', head: true })
        .gte('created_at', new Date(new Date().setHours(0, 0, 0, 0)).toISOString()),
      supabase
        .from('extractions')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'error'),
      supabase
        .from('extractions')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'done'),
    ]);

    const totalExtractions = extractionsResult.count ?? 0;
    const successRate = totalExtractions > 0
      ? Math.round(((doneResult.count ?? 0) / totalExtractions) * 100)
      : 0;

    return c.json({
      users: {
        total: usersResult.count ?? 0,
      },
      extractions: {
        total: totalExtractions,
        today: todayExtractionsResult.count ?? 0,
        last7Days: recentExtractionsResult.count ?? 0,
        errors: errorResult.count ?? 0,
        successRate,
      },
    });
  } catch (err) {
    console.error('[Admin] Stats error:', err);
    return c.json({ error: 'Failed to fetch stats' }, 500);
  }
});

// ── GET /admin/users — list all users with extraction counts ──
adminRoute.get('/admin/users', async (c) => {
  try {
    const parsed = paginationSchema.safeParse({ page: c.req.query('page'), limit: c.req.query('limit') });
    const { page, limit } = parsed.success ? parsed.data : { page: 1, limit: 20 };
    const offset = (page - 1) * limit;

    const { count: total } = await supabase
      .from('profiles')
      .select('id', { count: 'exact', head: true });

    const { data: users, error } = await supabase
      .from('profiles')
      .select('id, email, display_name, avatar_url, role, created_at')
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) {
      console.error('[admin] DB error:', error.message);
      return c.json({ error: 'An internal error occurred.' }, 500);
    }

    const userIds = (users ?? []).map((u) => u.id);
    const { data: extractionCounts } = userIds.length > 0
      ? await supabase.from('extractions').select('user_id').in('user_id', userIds)
      : { data: [] };

    const countMap = new Map<string, number>();
    for (const row of extractionCounts ?? []) {
      if (row.user_id) {
        countMap.set(row.user_id, (countMap.get(row.user_id) ?? 0) + 1);
      }
    }

    const usersWithCounts = (users ?? []).map((user) => ({
      ...user,
      extractionCount: countMap.get(user.id) ?? 0,
    }));

    return c.json({
      data: usersWithCounts,
      meta: {
        total: total ?? 0,
        page,
        limit,
        totalPages: Math.ceil((total ?? 0) / limit),
      },
    });
  } catch (err) {
    console.error('[Admin] Users error:', err);
    return c.json({ error: 'Failed to fetch users' }, 500);
  }
});

// ── GET /admin/extractions — list all extractions across all users ──
adminRoute.get('/admin/extractions', async (c) => {
  try {
    const parsed2 = paginationSchema.safeParse({ page: c.req.query('page'), limit: c.req.query('limit'), search: c.req.query('search') });
    const { page, limit, search: searchParam } = parsed2.success ? parsed2.data : { page: 1, limit: 20, search: undefined };
    const search = searchParam || '';
    const status = c.req.query('status') || '';
    const offset = (page - 1) * limit;

    let query = supabase
      .from('extractions')
      .select('id, url, domain, model, status, user_id, created_at, completed_at, error', { count: 'exact' });

    if (search) {
      query = query.ilike('domain', `%${search}%`);
    }

    if (status) {
      query = query.eq('status', status);
    }

    const { data, count, error } = await query
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) {
      console.error('[admin] DB error:', error.message);
      return c.json({ error: 'An internal error occurred.' }, 500);
    }

    const userIds = [...new Set((data ?? []).map((e) => e.user_id).filter(Boolean))];
    const { data: profiles } = userIds.length > 0
      ? await supabase.from('profiles').select('id, email, display_name').in('id', userIds)
      : { data: [] };

    const profileMap = new Map(
      (profiles ?? []).map((p) => [p.id, { email: p.email, displayName: p.display_name }]),
    );

    const enriched = (data ?? []).map((extraction) => ({
      ...extraction,
      userEmail: extraction.user_id ? profileMap.get(extraction.user_id)?.email ?? 'Unknown' : 'Unassigned',
      userDisplayName: extraction.user_id ? profileMap.get(extraction.user_id)?.displayName ?? '' : '',
    }));

    return c.json({
      data: enriched,
      meta: {
        total: count ?? 0,
        page,
        limit,
        totalPages: Math.ceil((count ?? 0) / limit),
      },
    });
  } catch (err) {
    console.error('[Admin] Extractions error:', err);
    return c.json({ error: 'Failed to fetch extractions' }, 500);
  }
});
