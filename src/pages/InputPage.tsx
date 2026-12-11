import { useState, useEffect, useRef, type FormEvent, type KeyboardEvent } from 'react';
import { TransitionLink } from '@/components/TransitionLink';
import { BrandLogo } from '@/components/BrandLogo';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowRight, Link2, Loader2, Globe } from 'lucide-react';
import { ModeToggle, CardScan } from '@/components/ModeToggle';
import { useModeState } from '@/hooks/use-mode-state';
import { BorderBeam } from 'border-beam';
import { useAnimatedNavigate } from '@/hooks/use-animated-navigate';
import { useExtractionStore, getPersistedExtraction } from '@/stores/extractionStore';
import { useConnectionStore, isConnected, type ConnectionStatus } from '@/stores/connectionStore';
import { useHistoryStore } from '@/stores/historyStore';
import type { ModelChoice } from '@/types/extraction';

/* ── Nav scroll detection ── */
function useNavScroll() {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = ref.current;
    if (!nav) return;
    const handler = () => {
      if (window.scrollY > 40) nav.classList.add('lp-nav--scrolled');
      else nav.classList.remove('lp-nav--scrolled');
    };
    window.addEventListener('scroll', handler, { passive: true });
    handler();
    return () => window.removeEventListener('scroll', handler);
  }, []);
  return ref;
}

/** Short label for the AI connection pill in the nav. */
function connectionLabel(status: ConnectionStatus): string {
  if (status.provider === 'api') return 'API key';
  const plan = status.claude.plan;
  return plan ? `Claude · ${plan.charAt(0).toUpperCase()}${plan.slice(1)}` : 'Claude account';
}

export default function InputPage() {
  const navigate = useAnimatedNavigate();
  const { setUrl, setModel, status } = useExtractionStore();
  const { status: connection, fetchStatus } = useConnectionStore();
  const { extractions, fetchHistory } = useHistoryStore();
  const [url, setUrlLocal] = useState('');
  const [model, setModelLocal] = useState<ModelChoice>('sonnet');
  const modeState = useModeState(model);
  const loading = status === 'extracting';
  const persisted = getPersistedExtraction();

  const navRef = useNavScroll();
  const connected = isConnected(connection);

  useEffect(() => {
    fetchHistory(1);
    fetchStatus();
  }, [fetchHistory, fetchStatus]);

  const recentExtractions = extractions.slice(0, 8);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!connected) {
      toast.error('Connect your Claude account or add an API key first');
      navigate('/settings');
      return;
    }
    let normalized = url.trim();
    if (!normalized) return;
    if (!normalized.startsWith('http://') && !normalized.startsWith('https://')) {
      normalized = `https://${normalized}`;
    }
    try { new URL(normalized); } catch { toast.error('Please enter a valid URL'); return; }
    setUrl(normalized);
    setModel(model);
    navigate('/extract');
  };

  const handleKeyDown = (e: KeyboardEvent) => { if (e.key === 'Enter') handleSubmit(e); };

  return (
    <div className="lp-root lp-dark">

      {/* ═══════ Nav — fixed, 96px, transparent → blur on scroll ═══════ */}
      <nav ref={navRef} className="lp-nav">
        <TransitionLink to="/" className="lp-nav-brand-link" aria-label="Design Claw home"><BrandLogo size="lg" /></TransitionLink>

        <div className="lp-nav-links">
          <button onClick={() => navigate('/history')} className="lp-btn-ghost">History</button>
          {connection && (
            connected ? (
              <button
                onClick={() => navigate('/settings')}
                className="lp-btn-ghost"
                style={{ display: 'flex', alignItems: 'center', gap: 7.5 }}
                title="AI connection"
              >
                <span style={{ width: 6, height: 6, borderRadius: 9999, background: '#22C55E' }} />
                {connectionLabel(connection)}
              </button>
            ) : (
              <button onClick={() => navigate('/settings')} className="lp-btn-primary lp-btn-primary--sm">
                Connect Claude
              </button>
            )
          )}
        </div>
      </nav>


      {/* ═══════ Hero ═══════ */}
      <section className="lp-hero" style={recentExtractions.length > 0 ? { minHeight: 'auto', paddingTop: 140, paddingBottom: 74.96 } : undefined}>
        <div className="lp-hero-inner lp-stagger">

          {/* In-progress banner — inside hero, above heading */}
          {persisted && (
            <button
              onClick={() => navigate('/extract')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 11.24,
                width: '100%',
                maxWidth: 420,
                padding: '11.24px 18.74px',
                borderRadius: 9999,
                border: '1px solid var(--lp-200)',
                background: 'var(--lp-50)',
                cursor: 'pointer',
                textAlign: 'left',
                transition: 'background 0.15s ease, border-color 0.15s ease',
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--lp-canvas)'; e.currentTarget.style.borderColor = 'var(--lp-300)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'var(--lp-50)'; e.currentTarget.style.borderColor = 'var(--lp-200)'; }}
            >
              <Loader2 style={{ width: 14, height: 14, flexShrink: 0, color: 'var(--lp-400)' }} className="animate-spin" />
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ fontSize: 13.12, fontWeight: 700, letterSpacing: '-0.0125em', color: 'var(--lp-900)', lineHeight: 1.4 }}>Extraction in progress</p>
                <p style={{ fontSize: 11.2, color: 'var(--lp-400)', lineHeight: 1.4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{persisted.url}</p>
              </div>
              <ArrowRight style={{ width: 14, height: 14, flexShrink: 0, color: 'var(--lp-300)' }} />
            </button>
          )}

          <span className="lp-badge">Beta</span>

          <h1 className="lp-hero-heading">
            Make your AI build with{' '}<span className="lp-gradient-text">any design style</span>
          </h1>

          <p className="lp-hero-sub">
            Paste a URL. Get a design kit that teaches your AI coding tool to build in that visual style.
          </p>

          <form onSubmit={handleSubmit} className="lp-hero-form">
            <BorderBeam size="md" colorVariant="colorful" theme="dark" strength={1} brightness={1.8} saturation={1.5} glowSize={1.5} active={!loading && model !== 'opus'} borderRadius={20} style={{ display: 'block', width: '100%' }}>
            <div className="lp-input-bar lp-composer" data-mode={model}>
              <span className="lp-composer-ring" aria-hidden="true" />
              <CardScan state={modeState} />
              <div className="lp-composer-url">
                <Link2 className="lp-composer-url-icon" aria-hidden="true" />
                <input
                  type="text"
                  placeholder="stripe.com"
                  aria-label="Website URL"
                  value={url}
                  onChange={(e) => setUrlLocal(e.target.value)}
                  onKeyDown={handleKeyDown}
                  disabled={loading}
                />
              </div>
              <div className="lp-composer-actions">
                <ModeToggle value={model} onChange={setModelLocal} disabled={loading} state={modeState} />
                <button type="submit" disabled={loading || !url.trim()} className="lp-btn-primary">
                  {loading ? <Loader2 style={{ width: 16, height: 16 }} className="animate-spin" /> : 'Extract'}
                </button>
              </div>
            </div>
            </BorderBeam>

          </form>

          {connection && !connected && (
            <p className="lp-tiny">
              First, <TransitionLink to="/settings" style={{ textDecoration: 'underline', textUnderlineOffset: 2 }}>connect your Claude account or add an API key</TransitionLink>.
            </p>
          )}
        </div>

        {/* Recent extractions — inside hero, below the form */}
        {recentExtractions.length > 0 && (
          <div style={{ width: '100%', maxWidth: 680, marginTop: 44.97 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18.74 }}>
              <p className="lp-body-sm" style={{ color: 'var(--lp-900)', fontWeight: 700 }}>Recent extractions</p>
              <button onClick={() => navigate('/history')} className="lp-btn-ghost" style={{ display: 'flex', alignItems: 'center', gap: 3.75 }}>
                View all <ArrowRight style={{ width: 12, height: 12 }} />
              </button>
            </div>

            <div className="hide-scrollbar" style={{ display: 'flex', gap: 14.99, overflowX: 'auto' }}>
              {recentExtractions.map((extraction, i) => (
                <button
                  key={extraction.id}
                  onClick={() => navigate(`/history/${extraction.id}`)}
                  className="lp-recent-card"
                  style={{
                    flex: '0 0 auto',
                    width: 164,
                    background: 'var(--lp-canvas)',
                    border: '1px solid var(--lp-200)',
                    borderRadius: 16,
                    overflow: 'hidden',
                    cursor: 'pointer',
                    textAlign: 'left',
                    padding: 0,
                    opacity: 0,
                    animation: `lp-stagger-in 0.5s cubic-bezier(0.16, 1, 0.3, 1) ${0.1 + i * 0.06}s forwards`,
                    transition: 'box-shadow 0.2s ease, transform 0.15s ease',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.boxShadow = 'var(--lp-card-hover-shadow)';
                    e.currentTarget.style.transform = 'translateY(-2px)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.boxShadow = 'none';
                    e.currentTarget.style.transform = 'translateY(0)';
                  }}
                >
                  {extraction.thumbnailUrl ? (
                    <div style={{ height: 88, width: '100%', overflow: 'hidden', background: 'var(--lp-100)' }}>
                      <img
                        src={extraction.thumbnailUrl}
                        alt={extraction.domain}
                        decoding="async"
                        style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top' }}
                      />
                    </div>
                  ) : (
                    <div style={{ height: 88, width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--lp-100)' }}>
                      <Globe style={{ width: 22, height: 22, color: 'var(--lp-300)' }} />
                    </div>
                  )}
                  <div style={{ padding: '11.24px 14.99px' }}>
                    <p className="lp-body-sm" style={{ color: 'var(--lp-900)', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {extraction.domain}
                    </p>
                    <p className="lp-tiny">
                      {new Date(extraction.created_at).toLocaleDateString()}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>




      {/* ═══════ Footer ═══════ */}
      <footer style={{ borderTop: '1px solid var(--lp-100)' }}>
        <div className="lp-container" style={{ padding: '44.97px 0', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span className="lp-tiny" style={{ color: 'var(--lp-300)' }}>Design Claw</span>
          <TransitionLink to="/settings" className="lp-btn-ghost" style={{ fontSize: 11.2 }}>AI connection</TransitionLink>
        </div>
      </footer>
    </div>
  );
}
