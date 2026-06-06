import 'dotenv/config';
import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { healthRoute } from './routes/health.js';
import { extractRoute } from './routes/extract.js';
import { regenerateRoute } from './routes/regenerate.js';
import { historyRoute } from './routes/history.js';
import { narrativeRoute } from './routes/narrative.js';
import { adminRoute } from './routes/admin.js';
import { closeBrowser } from './services/crawler.js';
import { securityHeaders } from './middleware/security.js';
import { apiLimiter } from './middleware/rateLimit.js';

const app = new Hono();

// Security headers on all responses
app.use('/*', securityHeaders);

// Global rate limit: 60 requests per minute per user/IP
app.use('/api/*', apiLimiter);

app.use('/*', cors({
  origin: [
    'http://localhost:8080',
    'http://localhost:5173',
    ...(process.env.CORS_ORIGINS ? process.env.CORS_ORIGINS.split(',') : []),
  ],
  allowMethods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization'],
}));

// Global error handler — catch unhandled errors and log them
app.onError((err, c) => {
  console.error(`[server] Unhandled error on ${c.req.method} ${c.req.path}:`, err.message);
  return c.json({ error: 'An internal error occurred.' }, 500);
});

app.route('/api', healthRoute);
app.route('/api', extractRoute);
app.route('/api', regenerateRoute);
app.route('/api', historyRoute);
app.route('/api', narrativeRoute);
app.route('/api', adminRoute);

const port = parseInt(process.env.PORT || '3001', 10);

serve({ fetch: app.fetch, port }, () => {
  console.log(`DesignClaw server running on http://localhost:${port}`);
});

const shutdown = async () => {
  console.log('Shutting down...');
  await closeBrowser();
  process.exit(0);
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
