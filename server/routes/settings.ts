import { Hono } from 'hono';
import { z } from 'zod';
import { getClaudeAuthStatus, startClaudeLogin } from '../utils/claudeCode.js';
import { getApiKey, getProvider, readSettings, writeSettings } from '../utils/settings.js';

export const settingsRoute = new Hono();

async function buildStatus() {
  const apiKey = getApiKey();
  return {
    provider: getProvider(),
    apiKey: {
      set: Boolean(apiKey),
      last4: apiKey ? apiKey.slice(-4) : null,
      fromEnv: Boolean(apiKey) && !readSettings().apiKey,
    },
    claude: await getClaudeAuthStatus(),
  };
}

// Current AI connection: chosen provider, API key presence, Claude account status
settingsRoute.get('/settings', async (c) => c.json(await buildStatus()));

const updateSchema = z.object({
  provider: z.enum(['api', 'claude-code']).optional(),
  apiKey: z
    .string()
    .trim()
    .regex(/^sk-ant-[A-Za-z0-9_-]{20,}$/, 'That does not look like an Anthropic API key (sk-ant-…).')
    .nullable()
    .optional(),
});

// Save the provider choice and/or API key (null removes the saved key)
settingsRoute.put('/settings', async (c) => {
  const parsed = updateSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: parsed.error.errors[0]?.message ?? 'Invalid settings' }, 400);
  }

  const current = readSettings();
  const { provider, apiKey } = parsed.data;
  writeSettings({
    ...current,
    ...(provider ? { provider } : {}),
    ...(apiKey !== undefined ? { apiKey: apiKey ?? undefined } : {}),
  });

  return c.json(await buildStatus());
});

// Start the Claude account sign-in (opens the browser on this computer)
settingsRoute.post('/settings/claude-login', async (c) => {
  try {
    const { url } = await startClaudeLogin();
    return c.json({ url });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : 'Could not start sign-in' }, 500);
  }
});
