import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, ExternalLink, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAnimatedNavigate } from '@/hooks/use-animated-navigate';
import { useConnectionStore, type AiProvider, type ConnectionStatus } from '@/stores/connectionStore';

const LOGIN_POLL_MS = 2000;
const LOGIN_POLL_LIMIT_MS = 5 * 60_000;
const INSTALL_URL = 'https://claude.com/claude-code';

function planLabel(plan: string | null): string {
  if (!plan) return 'Claude plan';
  return `${plan.charAt(0).toUpperCase()}${plan.slice(1)} plan`;
}

interface OptionCardProps {
  readonly selected: boolean;
  readonly title: string;
  readonly subtitle: string;
  readonly onSelect: () => void;
  readonly children: React.ReactNode;
}

function OptionCard({ selected, title, subtitle, onSelect, children }: OptionCardProps) {
  return (
    <div
      className={`rounded-2xl border bg-white transition-colors ${selected ? 'border-gray-900' : 'border-gray-200 hover:border-gray-300'}`}
    >
      <button type="button" onClick={onSelect} className="flex w-full items-start gap-3 p-5 text-left">
        <span
          className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${selected ? 'border-gray-900 bg-gray-900' : 'border-gray-300'}`}
        >
          {selected && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
        </span>
        <span>
          <span className="block text-sm font-medium tracking-tight text-gray-900">{title}</span>
          <span className="mt-0.5 block text-xs font-normal tracking-tight text-gray-500">{subtitle}</span>
        </span>
      </button>
      {selected && <div className="border-t border-gray-100 px-5 py-4">{children}</div>}
    </div>
  );
}

function ClaudeAccountPanel({ status }: { readonly status: ConnectionStatus }) {
  const { fetchStatus, startClaudeLogin } = useConnectionStore();
  const [waiting, setWaiting] = useState(false);
  const [loginUrl, setLoginUrl] = useState<string | null>(null);
  const pollRef = useRef<number | null>(null);

  useEffect(() => () => { if (pollRef.current) window.clearInterval(pollRef.current); }, []);

  const handleSignIn = async () => {
    setWaiting(true);
    setLoginUrl(null);
    try {
      const url = await startClaudeLogin();
      setLoginUrl(url);
      const startedAt = Date.now();
      pollRef.current = window.setInterval(async () => {
        const next = await fetchStatus();
        const timedOut = Date.now() - startedAt > LOGIN_POLL_LIMIT_MS;
        if (next?.claude.loggedIn || timedOut) {
          if (pollRef.current) window.clearInterval(pollRef.current);
          pollRef.current = null;
          setWaiting(false);
          if (next?.claude.loggedIn) toast.success('Claude account connected');
        }
      }, LOGIN_POLL_MS);
    } catch (err) {
      setWaiting(false);
      toast.error(err instanceof Error ? err.message : 'Could not start sign-in');
    }
  };

  if (!status.claude.installed) {
    return (
      <div className="space-y-3">
        <p className="text-xs font-normal tracking-tight text-gray-600">
          Claude Code isn&apos;t installed on this computer. Install it, then come back here to sign in.
        </p>
        <div className="flex items-center gap-2">
          <a
            href={INSTALL_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-foreground px-4 py-2 text-xs font-medium tracking-tight text-white transition-all hover:bg-zinc-900"
          >
            Install Claude Code <ExternalLink className="h-3 w-3" />
          </a>
          <button
            onClick={() => fetchStatus()}
            className="rounded-xl border border-gray-200 px-4 py-2 text-xs font-medium tracking-tight text-gray-700 transition-colors hover:border-gray-300"
          >
            Check again
          </button>
        </div>
      </div>
    );
  }

  if (status.claude.loggedIn) {
    return (
      <div className="flex items-center gap-2 text-xs tracking-tight">
        <Check className="h-3.5 w-3.5 text-gray-900" />
        <span className="font-medium text-gray-900">{status.claude.email ?? 'Signed in'}</span>
        <span className="text-gray-400">·</span>
        <span className="font-normal text-gray-500">{planLabel(status.claude.plan)}</span>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-xs font-normal tracking-tight text-gray-600">
        Sign in once with the Claude account you use for Claude.ai. Extractions then count against your plan&apos;s usage.
      </p>
      <button
        onClick={handleSignIn}
        disabled={waiting}
        className="inline-flex items-center gap-2 rounded-xl bg-foreground px-4 py-2 text-xs font-medium tracking-tight text-white transition-all hover:bg-zinc-900 active:scale-[0.98] disabled:opacity-60"
      >
        {waiting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
        {waiting ? 'Waiting for sign-in…' : 'Sign in with Claude'}
      </button>
      {waiting && loginUrl && (
        <p className="text-xs font-normal tracking-tight text-gray-500">
          A browser tab should have opened. If not,{' '}
          <a href={loginUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-gray-900 underline underline-offset-2">
            open the sign-in page
          </a>
          .
        </p>
      )}
    </div>
  );
}

function ApiKeyPanel({ status }: { readonly status: ConnectionStatus }) {
  const { save } = useConnectionStore();
  const [value, setValue] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSave = async (apiKey: string | null) => {
    setSaving(true);
    try {
      await save({ apiKey });
      setValue('');
      toast.success(apiKey ? 'API key saved' : 'API key removed');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save the key');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3">
      {status.apiKey.set && (
        <div className="flex items-center gap-2 text-xs tracking-tight">
          <Check className="h-3.5 w-3.5 text-gray-900" />
          <span className="font-medium text-gray-900">Key saved</span>
          <span className="font-mono text-gray-500">sk-ant-…{status.apiKey.last4}</span>
          {status.apiKey.fromEnv ? (
            <span className="text-gray-400">(from .env)</span>
          ) : (
            <button
              onClick={() => handleSave(null)}
              disabled={saving}
              className="ml-1 font-medium text-gray-500 underline-offset-2 hover:text-gray-900 hover:underline"
            >
              Remove
            </button>
          )}
        </div>
      )}
      <form
        onSubmit={(e) => { e.preventDefault(); if (value.trim()) handleSave(value.trim()); }}
        className="flex items-center gap-2"
      >
        <input
          type="password"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={status.apiKey.set ? 'Replace with a new key' : 'sk-ant-…'}
          autoComplete="off"
          className="w-full max-w-xs rounded-xl border border-gray-200 bg-white px-4 py-2 text-xs font-normal tracking-tight outline-none transition-all placeholder:text-gray-400 focus:border-gray-300 focus:ring-2 focus:ring-foreground/10"
        />
        <button
          type="submit"
          disabled={!value.trim() || saving}
          className="rounded-xl bg-foreground px-4 py-2 text-xs font-medium tracking-tight text-white transition-all hover:bg-zinc-900 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-30"
        >
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Save'}
        </button>
      </form>
      <p className="text-xs font-normal tracking-tight text-gray-500">
        Billed per use on your Anthropic account. Get a key at{' '}
        <a href="https://console.anthropic.com/" target="_blank" rel="noopener noreferrer" className="font-medium text-gray-900 underline underline-offset-2">
          console.anthropic.com
        </a>
        . The key stays on this computer.
      </p>
    </div>
  );
}

export default function SettingsPage() {
  const navigate = useAnimatedNavigate();
  const { status, error, fetchStatus, save } = useConnectionStore();

  useEffect(() => { fetchStatus(); }, [fetchStatus]);

  const selectProvider = async (provider: AiProvider) => {
    if (status?.provider === provider) return;
    try {
      await save({ provider });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save');
    }
  };

  return (
    <div className="page-transition flex min-h-screen flex-col bg-white">
      <header className="border-b border-gray-200 px-6 py-3.5">
        <div className="mx-auto flex max-w-xl items-center gap-3">
          <button
            onClick={() => navigate('/')}
            className="rounded-md p-1 text-gray-400 transition-colors hover:text-gray-900"
            aria-label="Back"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <h1 className="text-sm font-medium tracking-tight text-gray-900">AI connection</h1>
        </div>
      </header>

      <main className="mx-auto w-full max-w-xl px-6 py-10">
        <div className="mb-6">
          <h2 className="text-sm font-medium tracking-tight text-gray-900">How DesignClaw talks to Claude</h2>
          <p className="mt-0.5 text-xs font-normal tracking-tight text-gray-500">
            Pick one. Everything runs on this computer, nothing is shared with us.
          </p>
        </div>

        {!status && !error && (
          <div className="flex justify-center py-10">
            <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
          </div>
        )}

        {!status && error && (
          <p className="text-xs font-normal tracking-tight text-gray-600">{error}</p>
        )}

        {status && (
          <div className="space-y-3">
            <OptionCard
              selected={status.provider === 'claude-code'}
              title="Claude account"
              subtitle="Use your Claude Pro or Max plan through Claude Code. No API key needed."
              onSelect={() => selectProvider('claude-code')}
            >
              <ClaudeAccountPanel status={status} />
            </OptionCard>

            <OptionCard
              selected={status.provider === 'api'}
              title="Anthropic API key"
              subtitle="Pay per use with your own key from the Anthropic Console."
              onSelect={() => selectProvider('api')}
            >
              <ApiKeyPanel status={status} />
            </OptionCard>
          </div>
        )}
      </main>
    </div>
  );
}
