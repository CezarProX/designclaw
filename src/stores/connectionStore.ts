import { create } from 'zustand';
import { apiFetch } from '@/lib/api';

export type AiProvider = 'api' | 'claude-code';

export interface ConnectionStatus {
  readonly provider: AiProvider;
  readonly apiKey: { readonly set: boolean; readonly last4: string | null; readonly fromEnv: boolean };
  readonly claude: {
    readonly installed: boolean;
    readonly loggedIn: boolean;
    readonly email: string | null;
    readonly plan: string | null;
  };
}

interface ConnectionStore {
  readonly status: ConnectionStatus | null;
  readonly loading: boolean;
  readonly error: string | null;
  fetchStatus: () => Promise<ConnectionStatus | null>;
  save: (patch: { provider?: AiProvider; apiKey?: string | null }) => Promise<ConnectionStatus>;
  startClaudeLogin: () => Promise<string | null>;
  signOutClaude: () => Promise<ConnectionStatus>;
}

async function readError(res: Response, fallback: string): Promise<string> {
  const body = (await res.json().catch(() => null)) as { error?: string } | null;
  return body?.error ?? fallback;
}

/** True when the selected provider can actually generate right now. */
export function isConnected(status: ConnectionStatus | null): boolean {
  if (!status) return false;
  return status.provider === 'api' ? status.apiKey.set : status.claude.loggedIn;
}

export const useConnectionStore = create<ConnectionStore>((set) => ({
  status: null,
  loading: false,
  error: null,

  fetchStatus: async () => {
    set({ loading: true, error: null });
    try {
      const res = await apiFetch('/api/settings');
      if (!res.ok) throw new Error(await readError(res, 'Could not reach the DesignClaw server'));
      const status = (await res.json()) as ConnectionStatus;
      set({ status, loading: false });
      return status;
    } catch (err) {
      set({ loading: false, error: err instanceof Error ? err.message : 'Could not reach the DesignClaw server' });
      return null;
    }
  },

  save: async (patch) => {
    const res = await apiFetch('/api/settings', { method: 'PUT', body: JSON.stringify(patch) });
    if (!res.ok) throw new Error(await readError(res, 'Could not save settings'));
    const status = (await res.json()) as ConnectionStatus;
    set({ status });
    return status;
  },

  startClaudeLogin: async () => {
    const res = await apiFetch('/api/settings/claude-login', { method: 'POST', body: '{}' });
    if (!res.ok) throw new Error(await readError(res, 'Could not start sign-in'));
    const { url } = (await res.json()) as { url: string | null };
    return url;
  },

  signOutClaude: async () => {
    const res = await apiFetch('/api/settings/claude-logout', { method: 'POST', body: JSON.stringify({ confirm: 'sign-out-everywhere' }) });
    if (!res.ok) throw new Error(await readError(res, 'Could not sign out'));
    const status = (await res.json()) as ConnectionStatus;
    set({ status });
    return status;
  },
}));
