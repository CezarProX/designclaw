import { useEffect, useRef, useState, type ReactNode } from 'react';
import { TransitionLink } from '@/components/TransitionLink';
import { AnimatePresence, MotionConfig, motion, type Transition, type Variants } from 'framer-motion';
import { Check, ExternalLink, KeyRound, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAnimatedNavigate, isInAppNavigation } from '@/hooks/use-animated-navigate';
import { useConnectionStore, isConnected, type AiProvider, type ConnectionStatus } from '@/stores/connectionStore';
import { BrandLogo, BrandMark } from '@/components/BrandLogo';
import { ClaudeMark } from '@/components/ClaudeMark';
import '@/styles/settings.css';

const LOGIN_POLL_MS = 2000;
const LOGIN_POLL_LIMIT_MS = 5 * 60_000;
const INSTALL_URL = 'https://claude.com/claude-code';

/* One easing for the whole page: quick start, long soft landing, no bounce. */
const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];
const OPEN: Transition = { duration: 0.42, ease: EASE };

/* Entrance: the bridge, the heading and the cards rise in, one after another. */
const PAGE: Variants = { hidden: {}, shown: { transition: { staggerChildren: 0.08, delayChildren: 0.05 } } };
const RISE: Variants = {
  hidden: { opacity: 0, y: 14, filter: 'blur(6px)' },
  shown: { opacity: 1, y: 0, filter: 'blur(0px)', transition: { duration: 0.6, ease: EASE } },
};

function planLabel(plan: string | null): string {
  if (!plan) return 'Claude plan';
  return `${plan.charAt(0).toUpperCase()}${plan.slice(1)} plan`;
}

/** Fades one short text into the next in place, so status changes never jump. */
function Swap({ value, className }: { readonly value: string; readonly className?: string }) {
  return (
    <span className={`st-swap ${className ?? ''}`.trim()}>
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span key={value} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.25, ease: EASE }}>
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/* ── The bridge: Design Claw ↔ Claude, with a status light on the link ── */
function ConnectionBridge({ status }: { readonly status: ConnectionStatus | null }) {
  const live = isConnected(status);
  const label = !status ? 'Checking…' : live ? 'Connected' : 'Not connected';
  return (
    <div className="st-bridge" data-live={live || undefined} data-checking={!status || undefined}>
      <BrandMark size={56} />
      <span className="st-bridge-link" aria-hidden="true">
        <span className="st-bridge-dot" />
      </span>
      <ClaudeMark size={56} />
      <span className="st-bridge-label" role="status"><Swap value={label} /></span>
    </div>
  );
}

interface OptionCardProps {
  readonly selected: boolean;
  readonly icon: ReactNode;
  readonly title: string;
  readonly subtitle: string;
  readonly onSelect: () => void;
  readonly children: ReactNode;
}

/** A choice card. Its body opens and closes by height, so switching cards glides. */
function OptionCard({ selected, icon, title, subtitle, onSelect, children }: OptionCardProps) {
  return (
    <section className="st-card" data-selected={selected || undefined}>
      <button type="button" onClick={onSelect} className="st-card-head" aria-pressed={selected}>
        <span className="st-card-icon">{icon}</span>
        <span className="st-card-text">
          <span className="st-card-title">{title}</span>
          <span className="st-card-sub">{subtitle}</span>
        </span>
        <span className="st-radio" aria-hidden="true"><span /></span>
      </button>
      <AnimatePresence initial={false}>
        {selected && (
          <motion.div
            key="body"
            className="st-card-collapse"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1, transition: { height: OPEN, opacity: { duration: 0.3, delay: 0.08 } } }}
            exit={{ height: 0, opacity: 0, transition: { height: { duration: 0.34, ease: EASE }, opacity: { duration: 0.16 } } }}
          >
            <div className="st-card-body">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

/** Same footprint as a real card, so nothing moves when the status arrives. */
function CardSkeleton() {
  return (
    <div className="st-card st-card--ghost" aria-hidden="true">
      <div className="st-card-head">
        <span className="st-ghost st-ghost--tile" />
        <span className="st-card-text">
          <span className="st-ghost st-ghost--title" />
          <span className="st-ghost st-ghost--line" />
        </span>
        <span className="st-radio" />
      </div>
    </div>
  );
}

function SignOut() {
  const { signOutClaude } = useConnectionStore();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleSignOut = async () => {
    setBusy(true);
    try {
      await signOutClaude();
      toast.success('Signed out of Claude Code');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not sign out');
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  };

  return (
    <>
      {!confirming && (
        <button type="button" onClick={() => setConfirming(true)} className="st-btn st-btn--quiet">Sign out</button>
      )}
      <AnimatePresence initial={false}>
        {confirming && (
          <motion.div
            key="confirm"
            className="st-confirm-wrap"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1, transition: { height: OPEN, opacity: { duration: 0.25, delay: 0.06 } } }}
            exit={{ height: 0, opacity: 0, transition: { height: { duration: 0.3, ease: EASE }, opacity: { duration: 0.14 } } }}
          >
            <div className="st-confirm">
              <p>
                This signs Claude Code out on this whole computer, including Claude Code in your terminal and other apps that use it.
                You can sign back in here.
              </p>
              <div className="st-row">
                <button type="button" onClick={handleSignOut} disabled={busy} className="st-btn st-btn--danger">
                  {busy && <Loader2 className="animate-spin" aria-hidden="true" />}
                  Sign out of Claude Code
                </button>
                <button type="button" onClick={() => setConfirming(false)} disabled={busy} className="st-btn">Cancel</button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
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
      <div className="st-stack">
        <p className="st-note">Claude Code isn&apos;t installed on this computer. Install it, then come back here to sign in.</p>
        <div className="st-row">
          <a href={INSTALL_URL} target="_blank" rel="noopener noreferrer" className="st-btn st-btn--primary">
            Install Claude Code <ExternalLink aria-hidden="true" />
          </a>
          <button type="button" onClick={() => fetchStatus()} className="st-btn">Check again</button>
        </div>
      </div>
    );
  }

  if (status.claude.loggedIn) {
    const who = status.claude.email ?? 'Signed in';
    return (
      <div className="st-stack">
        <div className="st-account">
          <span className="st-avatar" aria-hidden="true">{who.charAt(0).toUpperCase()}</span>
          <span className="st-account-text">
            <span className="st-account-name">{who}</span>
            <span className="st-account-meta"><Check aria-hidden="true" /> Signed in via Claude Code</span>
          </span>
          <span className="st-chip">{planLabel(status.claude.plan)}</span>
        </div>
        <div className="st-row st-row--end"><SignOut /></div>
      </div>
    );
  }

  return (
    <div className="st-stack">
      <p className="st-note">Sign in once with the Claude account you use for Claude.ai. Extractions then count against your plan&apos;s usage.</p>
      <div className="st-row">
        <button type="button" onClick={handleSignIn} disabled={waiting} className="st-btn st-btn--primary">
          {waiting && <Loader2 className="animate-spin" aria-hidden="true" />}
          {waiting ? 'Waiting for sign-in…' : 'Sign in with Claude'}
        </button>
      </div>
      {waiting && loginUrl && (
        <p className="st-note">
          A browser tab should have opened. If not,{' '}
          <a href={loginUrl} target="_blank" rel="noopener noreferrer" className="st-link">open the sign-in page</a>.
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
    <div className="st-stack">
      {status.apiKey.set && (
        <div className="st-account">
          <span className="st-avatar st-avatar--key" aria-hidden="true"><KeyRound /></span>
          <span className="st-account-text">
            <span className="st-account-name st-mono">sk-ant-…{status.apiKey.last4}</span>
            <span className="st-account-meta"><Check aria-hidden="true" /> {status.apiKey.fromEnv ? 'Read from .env' : 'Key saved on this computer'}</span>
          </span>
          {!status.apiKey.fromEnv && (
            <button type="button" onClick={() => handleSave(null)} disabled={saving} className="st-btn st-btn--quiet">Remove</button>
          )}
        </div>
      )}
      <form onSubmit={(e) => { e.preventDefault(); if (value.trim()) handleSave(value.trim()); }} className="st-field">
        <input
          type="password"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={status.apiKey.set ? 'Replace with a new key' : 'sk-ant-…'}
          autoComplete="off"
          aria-label="Anthropic API key"
        />
        <button type="submit" disabled={!value.trim() || saving} className="st-btn st-btn--primary">
          {saving ? <Loader2 className="animate-spin" aria-hidden="true" /> : 'Save'}
        </button>
      </form>
      <p className="st-note">
        Billed per use on your Anthropic account. Get a key at{' '}
        <a href="https://console.anthropic.com/" target="_blank" rel="noopener noreferrer" className="st-link">console.anthropic.com</a>.
        The key stays on this computer.
      </p>
    </div>
  );
}

export default function SettingsPage() {
  const navigate = useAnimatedNavigate();
  const { status, error, fetchStatus, save } = useConnectionStore();
  // The card switches the moment you click; the save runs behind it and reverts on failure.
  const [pending, setPending] = useState<AiProvider | null>(null);
  // Rise in on a fresh load; inside the app the route cross-fade is the entrance.
  const [entrance] = useState(() => !isInAppNavigation());

  useEffect(() => { fetchStatus(); }, [fetchStatus]);

  const provider = pending ?? status?.provider;
  const shown = status && provider ? { ...status, provider } : status;

  const selectProvider = async (next: AiProvider) => {
    if (provider === next) return;
    setPending(next);
    try {
      await save({ provider: next });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save');
    } finally {
      setPending(null);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="lp-root lp-dark st-page">
        <nav className="lp-nav st-nav">
          <TransitionLink to="/" className="lp-nav-brand-link" aria-label="Design Claw home"><BrandLogo size="lg" /></TransitionLink>
          <div className="lp-nav-links">
            <button type="button" onClick={() => navigate('/')} className="lp-btn-ghost">Home</button>
            <button type="button" onClick={() => navigate('/history')} className="lp-btn-ghost">History</button>
          </div>
        </nav>

        <motion.main className="st-main" variants={PAGE} initial={entrance ? 'hidden' : false} animate="shown">
          <motion.div variants={RISE}><ConnectionBridge status={shown} /></motion.div>

          <motion.header className="st-head" variants={RISE}>
            <h1>AI connection</h1>
            <p>Pick how Design Claw talks to Claude. Everything runs on this computer, nothing is shared with us.</p>
          </motion.header>

          <motion.div className="st-cards" variants={RISE}>
            {!shown && !error && (<><CardSkeleton /><CardSkeleton /></>)}
            {!shown && error && <p className="st-note st-note--center">{error}</p>}
            {shown && (
              <motion.div className="st-cards" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.35, ease: EASE }}>
                <OptionCard
                  selected={shown.provider === 'claude-code'}
                  icon={<ClaudeMark size={40} />}
                  title="Claude account"
                  subtitle="Use your Claude Pro or Max plan through Claude Code. No API key needed."
                  onSelect={() => selectProvider('claude-code')}
                >
                  <ClaudeAccountPanel status={shown} />
                </OptionCard>

                <OptionCard
                  selected={shown.provider === 'api'}
                  icon={<span className="st-key-tile"><KeyRound aria-hidden="true" /></span>}
                  title="Anthropic API key"
                  subtitle="Pay per use with your own key from the Anthropic Console."
                  onSelect={() => selectProvider('api')}
                >
                  <ApiKeyPanel status={shown} />
                </OptionCard>
              </motion.div>
            )}
          </motion.div>
        </motion.main>
      </div>
    </MotionConfig>
  );
}
