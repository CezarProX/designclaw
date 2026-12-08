import 'dotenv/config';
import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { healthRoute } from './routes/health.js';
import { extractRoute } from './routes/extract.js';
import { regenerateRoute } from './routes/regenerate.js';
import { historyRoute } from './routes/history.js';
import { narrativeRoute } from './routes/narrative.js';
import { settingsRoute } from './routes/settings.js';
import { sampleRoute } from './routes/sample.js';
import { closeBrowser } from './services/crawler.js';
import { securityHeaders } from './middleware/security.js';
import { localOnly } from './middleware/localOnly.js';
import { failStaleExtractions } from './utils/localStore.js';
import { DATA_DIR } from './utils/dataDir.js';
import { getProvider } from './utils/settings.js';

const app = new Hono();

// Security headers on all responses
app.use('/*', securityHeaders);

const allowedOrigins = [
  'http://localhost:8080',
  'http://127.0.0.1:8080',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  ...(process.env.CORS_ORIGINS ? process.env.CORS_ORIGINS.split(',').map((o) => o.trim()) : []),
];

// Local app, no accounts: only this computer may talk to the API
app.use('/api/*', localOnly(allowedOrigins));

app.use('/*', cors({
  origin: allowedOrigins,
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
app.route('/api', settingsRoute);
app.route('/api', sampleRoute);

const port = parseInt(process.env.PORT || '3001', 10);
const hostname = process.env.HOST || '127.0.0.1';

const stale = failStaleExtractions();
if (stale > 0) console.log(`Marked ${stale} interrupted extraction(s) as failed`);

serve({ fetch: app.fetch, port, hostname }, () => {
  console.log(`DesignClaw server running on http://localhost:${port}`);
  console.log(`Data folder: ${DATA_DIR} · AI: ${getProvider() === 'claude-code' ? 'your Claude account' : 'Anthropic API key'}`);
});

const shutdown = async () => {
  console.log('Shutting down...');
  await closeBrowser();
  process.exit(0);
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
