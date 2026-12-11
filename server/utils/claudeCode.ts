/**
 * Claude Code backend — runs the locally installed `claude` CLI in headless mode,
 * signed in with the local user's own Claude account, instead of calling the API.
 *
 * Each call spawns `claude -p` with no tools, no settings, no MCP servers and no
 * session persistence, sends one user message (text + base64 images) as
 * stream-json on stdin, and relays the raw Anthropic text deltas from stdout.
 */
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

const CLAUDE_BIN = process.env.CLAUDE_CODE_BIN || 'claude';
const STDERR_LIMIT = 4000;

// Empty working dir so the CLI never picks up a project CLAUDE.md.
let workDir: string | null = null;
function getWorkDir(): string {
  if (!workDir) workDir = mkdtempSync(join(tmpdir(), 'designclaw-cc-'));
  return workDir;
}

function log(level: 'info' | 'warn' | 'error', msg: string) {
  console[level](`[${new Date().toISOString()}] [claude-code] [${level}] ${msg}`);
}

/** Env for the child: drop API credentials so the CLI uses the account login. */
function childEnv(maxTokens: number): NodeJS.ProcessEnv {
  const env = { ...process.env };
  delete env.ANTHROPIC_API_KEY;
  delete env.ANTHROPIC_AUTH_TOKEN;
  delete env.ANTHROPIC_BASE_URL;
  env.CLAUDE_CODE_MAX_OUTPUT_TOKENS = String(maxTokens);
  env.MAX_THINKING_TOKENS = '0';
  return env;
}

/** The subset of CLI stream-json output lines this module reads. */
interface CliLine {
  type?: string;
  subtype?: string;
  is_error?: boolean;
  result?: string;
  event?: {
    type?: string;
    delta?: { type?: string; text?: string };
    message?: { model?: string };
  };
}

export interface ClaudeCodeRequest {
  model: string;
  systemPrompt: string;
  content: Array<{ type: string; [key: string]: unknown }>;
  maxTokens: number;
}

function friendlyError(raw: string): Error {
  const msg = raw.trim();
  if (/not logged in|please run \/login|invalid api key|authentication/i.test(msg)) {
    return new Error('Claude Code is not signed in. Run `claude` once in a terminal and log in with your Claude account.');
  }
  if (/usage limit|rate limit|limit reached|out of extra usage/i.test(msg)) {
    return new Error(`Your Claude plan's usage limit was reached: ${msg.slice(0, 300)}`);
  }
  return new Error(`Claude Code error: ${msg.slice(0, 500)}`);
}

/**
 * Stream a single completion through the local Claude Code CLI, yielding text chunks.
 */
export async function* streamFromClaudeCode(req: ClaudeCodeRequest): AsyncGenerator<string> {
  const args = [
    '-p',
    '--input-format', 'stream-json',
    '--output-format', 'stream-json',
    '--include-partial-messages',
    '--verbose',
    '--model', req.model,
    '--system-prompt', req.systemPrompt,
    '--tools', '',
    '--setting-sources', '',
    '--strict-mcp-config',
    '--no-session-persistence',
    '--max-turns', '1',
  ];

  const startMs = Date.now();
  log('info', `Request: model=${req.model} max_tokens=${req.maxTokens}`);

  const child = spawn(CLAUDE_BIN, args, {
    cwd: getWorkDir(),
    env: childEnv(req.maxTokens),
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  let spawnError: Error | null = null;
  child.on('error', (err: NodeJS.ErrnoException) => {
    spawnError = err.code === 'ENOENT'
      ? new Error('Claude Code CLI not found. Install it (https://claude.com/claude-code), log in once with `claude`, or set ANTHROPIC_API_KEY to use the API instead.')
      : err;
  });

  let stderr = '';
  child.stderr.on('data', (d: Buffer) => {
    if (stderr.length < STDERR_LIMIT) stderr += d.toString();
  });

  const exited = new Promise<number | null>((resolve) => child.on('close', (code) => resolve(code)));

  child.stdin.on('error', () => { /* surfaced via exit code / stderr */ });
  child.stdin.end(JSON.stringify({
    type: 'user',
    message: { role: 'user', content: req.content },
    parent_tool_use_id: null,
  }) + '\n');

  let textLen = 0;
  let gotResult = false;
  const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });

  try {
    for await (const line of lines) {
      if (!line.trim()) continue;
      let msg: CliLine;
      try { msg = JSON.parse(line) as CliLine; } catch { continue; }

      if (msg.type === 'stream_event') {
        const ev = msg.event;
        if (ev?.type === 'content_block_delta' && ev.delta?.type === 'text_delta' && ev.delta.text) {
          textLen += ev.delta.text.length;
          yield ev.delta.text;
        } else if (ev?.type === 'message_start') {
          log('info', `model=${ev.message?.model}`);
        }
        continue;
      }

      if (msg.type === 'result') {
        gotResult = true;
        if (msg.is_error || msg.subtype !== 'success') {
          throw friendlyError(String(msg.result || msg.subtype || 'unknown error'));
        }
      }
    }

    const code = await exited;
    if (spawnError) throw spawnError;
    if (!gotResult) {
      throw friendlyError(stderr || `claude exited with code ${code} and no result`);
    }
    const elapsed = ((Date.now() - startMs) / 1000).toFixed(1);
    log('info', `Done: ${textLen} chars, ${elapsed}s`);
  } finally {
    if (child.exitCode === null && !child.killed) child.kill('SIGTERM');
  }
}

// ── Account status & login ──

export interface ClaudeAuthStatus {
  readonly installed: boolean;
  readonly loggedIn: boolean;
  readonly email: string | null;
  readonly plan: string | null;
}

function runCli(args: string[], timeoutMs: number): Promise<{ code: number | null; stdout: string; missing: boolean }> {
  return new Promise((resolve) => {
    const child = spawn(CLAUDE_BIN, args, { env: childEnv(1024), stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let settled = false;
    const finish = (r: { code: number | null; stdout: string; missing: boolean }) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(r);
    };
    const timer = setTimeout(() => { child.kill('SIGTERM'); finish({ code: null, stdout, missing: false }); }, timeoutMs);
    child.stdout.on('data', (d: Buffer) => { stdout += d.toString(); });
    child.on('error', (err: NodeJS.ErrnoException) => finish({ code: null, stdout, missing: err.code === 'ENOENT' }));
    child.on('close', (code) => finish({ code, stdout, missing: false }));
  });
}

/** Ask the local CLI whether it is installed and signed in with a Claude account. */
export async function getClaudeAuthStatus(): Promise<ClaudeAuthStatus> {
  const { stdout, missing } = await runCli(['auth', 'status', '--json'], 15_000);
  if (missing) return { installed: false, loggedIn: false, email: null, plan: null };
  try {
    const s = JSON.parse(stdout) as { loggedIn?: boolean; authMethod?: string; email?: string; subscriptionType?: string };
    const loggedIn = Boolean(s.loggedIn) && s.authMethod === 'claude.ai';
    return { installed: true, loggedIn, email: loggedIn ? s.email ?? null : null, plan: loggedIn ? s.subscriptionType ?? null : null };
  } catch {
    return { installed: true, loggedIn: false, email: null, plan: null };
  }
}

let loginProcess: ReturnType<typeof spawn> | null = null;

/**
 * Sign the local Claude Code CLI out (`claude auth logout`). This is machine-wide: every
 * tool on this computer that uses the `claude` CLI loses the login, not just DesignClaw.
 */
export async function logoutClaude(): Promise<void> {
  if (loginProcess && loginProcess.exitCode === null) loginProcess.kill('SIGTERM');
  const { code, missing } = await runCli(['auth', 'logout'], 15_000);
  if (missing) throw new Error('Claude Code is not installed on this computer');
  if (code !== 0) throw new Error('Could not sign out of Claude Code');
  log('info', 'claude auth logout completed');
}
const LOGIN_TIMEOUT_MS = 5 * 60_000;

/**
 * Start `claude auth login` (it opens the browser on this Mac and waits for the
 * OAuth callback). Resolves with the sign-in URL as soon as the CLI prints it.
 */
export function startClaudeLogin(): Promise<{ url: string | null }> {
  if (loginProcess && loginProcess.exitCode === null) loginProcess.kill('SIGTERM');

  return new Promise((resolve, reject) => {
    const child = spawn(CLAUDE_BIN, ['auth', 'login', '--claudeai'], {
      env: childEnv(1024),
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    loginProcess = child;
    let output = '';
    let resolved = false;
    const done = (url: string | null) => { if (!resolved) { resolved = true; resolve({ url }); } };

    const killTimer = setTimeout(() => child.kill('SIGTERM'), LOGIN_TIMEOUT_MS);
    const urlTimer = setTimeout(() => done(null), 15_000);
    const onData = (d: Buffer) => {
      output += d.toString();
      const match = output.match(/https:\/\/\S+/);
      if (match) { clearTimeout(urlTimer); done(match[0]); }
    };
    child.stdout?.on('data', onData);
    child.stderr?.on('data', onData);
    child.on('error', (err: NodeJS.ErrnoException) => {
      clearTimeout(urlTimer);
      clearTimeout(killTimer);
      if (!resolved) {
        resolved = true;
        reject(err.code === 'ENOENT' ? new Error('Claude Code is not installed on this computer.') : err);
      }
    });
    child.on('close', (code) => {
      clearTimeout(urlTimer);
      clearTimeout(killTimer);
      if (loginProcess === child) loginProcess = null;
      log(code === 0 ? 'info' : 'warn', `claude auth login exited with code ${code}`);
      done(null);
    });
  });
}
