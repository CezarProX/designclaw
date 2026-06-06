import { useState, useEffect, useRef, type FormEvent, type KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import {
  ArrowRight, Link2, Loader2,
  Scan, Type, Palette, Box, Zap, Grid3X3,
  User, LogOut, Settings, Heart, Shield, Globe,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { useAnimatedNavigate } from '@/hooks/use-animated-navigate';
import { useExtractionStore, getPersistedExtraction } from '@/stores/extractionStore';
import { useAuthStore } from '@/stores/authStore';
import { useHistoryStore } from '@/stores/historyStore';
import type { ModelChoice } from '@/types/extraction';

/* ── Scroll reveal hook (IntersectionObserver) ── */
function useScrollReveal<T extends HTMLElement = HTMLDivElement>(threshold = 0.12) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { el.classList.add('lp-visible'); obs.unobserve(el); } },
      { threshold, rootMargin: '0px 0px -60px 0px' },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [threshold]);
  return ref;
}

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

/* ── Static data ── */

const CAPABILITIES = [
  { icon: Palette,  label: 'Colors',      desc: 'Every hex, CSS variable, gradient, and opacity. Backgrounds, text, borders, accents -- the full chromatic fingerprint.' },
  { icon: Type,     label: 'Typography',   desc: 'Font families and sources, the complete size/weight/line-height/tracking scale, plus @font-face URLs for self-hosting.' },
  { icon: Box,      label: 'Components',   desc: 'Buttons, cards, inputs, nav, badges. Exact computed styles, hover/focus/active states, and variant classification.' },
  { icon: Grid3X3,  label: 'Layout',       desc: 'Spacing tokens, section padding rhythm, container max-widths, grid patterns, sticky elements, and carousel detection.' },
  { icon: Zap,      label: 'Motion',       desc: 'CSS transitions, @keyframes, scroll behavior, GSAP/AOS/Locomotive detection, entrance patterns, and will-change hints.' },
  { icon: Scan,     label: 'Patterns',     desc: 'Heuristic classification: card system, button style, color strategy, typography approach, motion intensity, spacing density.' },
];

const STEPS = [
  {
    num: '1',
    title: 'Paste any URL',
    body: 'We launch a headless browser, navigate the page at three viewports (desktop, tablet, mobile), and capture full-page screenshots alongside the live DOM.',
  },
  {
    num: '2',
    title: 'Six extractors run in parallel',
    body: 'Source CSS, computed styles via getComputedStyle, HTML skeleton, class naming patterns, inline styles, data attributes, and animation library configs -- all captured automatically.',
  },
  {
    num: '3',
    title: 'AI writes the blueprint',
    body: 'Claude analyzes screenshots + all structured data and streams a 600-1000 line SKILL.md. One file that teaches any AI coding tool to build in that exact visual style.',
  },
];



export default function InputPage() {
  const navigate = useAnimatedNavigate();
  const { setUrl, setModel, status } = useExtractionStore();
  const { user, profile, signOut } = useAuthStore();
  const { extractions, fetchHistory } = useHistoryStore();
  const [url, setUrlLocal] = useState('');
  const [model, setModelLocal] = useState<ModelChoice>('sonnet');
  const loading = status === 'extracting';
  const persisted = getPersistedExtraction();

  const navRef = useNavScroll();
  const capRef = useScrollReveal<HTMLDivElement>();
  const stepsRef = useScrollReveal<HTMLDivElement>();
  const outputRef = useScrollReveal<HTMLDivElement>();
  const ctaRef = useScrollReveal<HTMLDivElement>();

  useEffect(() => {
    if (user) fetchHistory(1);
  }, [user, fetchHistory]);

  const recentExtractions = extractions.slice(0, 8);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!user) { navigate('/login'); return; }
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

  const initials = profile?.display_name
    ? profile.display_name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2)
    : (profile?.email?.charAt(0) ?? 'U').toUpperCase();

  return (
    <div className="lp-root">

      {/* ═══════ Nav — fixed, 96px, transparent → blur on scroll ═══════ */}
      <nav ref={navRef} className="lp-nav">
        <Link to="/" className="lp-nav-brand">Design Claw</Link>

        <div className="lp-nav-links">
          {user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="lp-avatar-hover" style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
                  {profile?.avatar_url ? (
                    <img src={profile.avatar_url} alt="" style={{ width: 32, height: 32, borderRadius: 9999 }} />
                  ) : (
                    <div style={{ width: 32, height: 32, borderRadius: 9999, background: '#F4F4F5', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <User style={{ width: 16, height: 16, color: '#71717A' }} />
                    </div>
                  )}
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56 p-0">
                <div style={{ padding: '14.99px', borderBottom: '1px solid #E4E4E7' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 11.24 }}>
                    <div style={{ width: 40, height: 40, borderRadius: 9999, background: '#F4F4F5', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                      {profile?.avatar_url
                        ? <img src={profile.avatar_url} alt="" style={{ width: 40, height: 40, borderRadius: 9999 }} />
                        : <span className="lp-body-sm" style={{ fontWeight: 700, color: '#3F3F46' }}>{initials}</span>
                      }
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <p className="lp-body" style={{ fontWeight: 700 }}>{profile?.display_name || 'User'}</p>
                      <p className="lp-tiny" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{profile?.email}</p>
                    </div>
                  </div>
                </div>
                <div style={{ padding: '7.5px 3.75px' }}>
                  <DropdownMenuItem onClick={() => navigate('/history')} className="cursor-pointer rounded-md mx-1">
                    <Heart style={{ width: 16, height: 16, marginRight: 11.24, color: '#A1A1AA' }} />
                    <span className="lp-body-sm" style={{ color: '#3F3F46' }}>My extractions</span>
                  </DropdownMenuItem>
                </div>
                <DropdownMenuSeparator />
                <div style={{ padding: '7.5px 3.75px' }}>
                  {profile?.role === 'admin' && (
                    <DropdownMenuItem onClick={() => navigate('/admin')} className="cursor-pointer rounded-md mx-1">
                      <Shield style={{ width: 16, height: 16, marginRight: 11.24, color: '#A1A1AA' }} />
                      <span className="lp-body-sm" style={{ color: '#3F3F46' }}>Admin panel</span>
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem onClick={() => navigate('/settings')} className="cursor-pointer rounded-md mx-1">
                    <Settings style={{ width: 16, height: 16, marginRight: 11.24, color: '#A1A1AA' }} />
                    <span className="lp-body-sm" style={{ color: '#3F3F46' }}>Settings</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => signOut()} className="cursor-pointer rounded-md mx-1">
                    <LogOut style={{ width: 16, height: 16, marginRight: 11.24, color: '#B90090' }} />
                    <span className="lp-body-sm" style={{ color: '#B90090' }}>Sign out</span>
                  </DropdownMenuItem>
                </div>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <>
              <button onClick={() => navigate('/login')} className="lp-btn-ghost">Log in</button>
              <button onClick={() => navigate('/signup')} className="lp-btn-primary lp-btn-primary--sm">
                Get started
              </button>
            </>
          )}
        </div>
      </nav>


      {/* ═══════ Hero ═══════ */}
      <section className="lp-hero" style={user && recentExtractions.length > 0 ? { minHeight: 'auto', paddingTop: 140, paddingBottom: 74.96 } : undefined}>
        <div className="lp-hero-inner lp-stagger">

          {/* In-progress banner — inside hero, above heading */}
          {persisted && user && (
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
                border: '1px solid #E4E4E7',
                background: '#FAFAFA',
                cursor: 'pointer',
                textAlign: 'left',
                transition: 'background 0.15s ease, border-color 0.15s ease',
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = '#FFFFFF'; e.currentTarget.style.borderColor = '#D4D4D8'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = '#FAFAFA'; e.currentTarget.style.borderColor = '#E4E4E7'; }}
            >
              <Loader2 style={{ width: 14, height: 14, flexShrink: 0, color: '#A1A1AA' }} className="animate-spin" />
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ fontSize: 13.12, fontWeight: 700, letterSpacing: '-0.0125em', color: '#18181B', lineHeight: 1.4 }}>Extraction in progress</p>
                <p style={{ fontSize: 11.2, color: '#A1A1AA', lineHeight: 1.4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{persisted.url}</p>
              </div>
              <ArrowRight style={{ width: 14, height: 14, flexShrink: 0, color: '#D4D4D8' }} />
            </button>
          )}

          <span className="lp-badge">Beta</span>

          <h1 className="lp-hero-heading">
            Make your AI build with{' '}<span className="lp-gradient-text">any design style</span>
          </h1>

          <p className="lp-hero-sub">
            Paste a URL. Get a file that teaches your AI coding tool to build in that exact visual style.
          </p>

          <form onSubmit={handleSubmit} className="lp-hero-form">
            <div className="lp-input-bar">
              <Link2 style={{ width: 18, height: 18, color: '#A1A1AA', flexShrink: 0, marginLeft: 14.99 }} />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    style={{
                      display: 'flex', alignItems: 'center', gap: 3.75,
                      padding: '7.5px 11.24px',
                      fontSize: 12, fontWeight: 500, letterSpacing: '-0.02em',
                      fontFamily: 'var(--lp-sans)',
                      color: '#3F3F46',
                      borderRight: '1px solid #E4E4E7',
                      background: 'none', border: 'none', borderRightStyle: 'solid', borderRightWidth: 1, borderRightColor: '#E4E4E7',
                      cursor: 'pointer', whiteSpace: 'nowrap',
                      transition: 'color 0.15s ease',
                    }}
                  >
                    {model === 'sonnet' ? 'Fast' : 'Pro'}
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-44 p-1">
                  <DropdownMenuItem onClick={() => setModelLocal('sonnet')} className="cursor-pointer flex-col items-start gap-0 py-2">
                    <span style={{ fontSize: 13, fontWeight: 500 }}>Fast</span>
                    <span style={{ fontSize: 11, color: '#A1A1AA', fontWeight: 400 }}>Quick extraction</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setModelLocal('opus')} className="cursor-pointer flex-col items-start gap-0 py-2">
                    <span style={{ fontSize: 13, fontWeight: 500 }}>Pro</span>
                    <span style={{ fontSize: 11, color: '#A1A1AA', fontWeight: 400 }}>Deeper analysis</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <input
                type="text"
                placeholder="stripe.com"
                value={url}
                onChange={(e) => setUrlLocal(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={loading}
              />
              <button
                type="submit"
                disabled={loading || !url.trim()}
                className="lp-btn-primary"
                style={{ marginRight: 3.75, padding: '11.24px 22.49px', fontSize: 15, borderRadius: 11.24 }}
              >
                {loading ? <Loader2 style={{ width: 18, height: 18 }} className="animate-spin" /> : 'Extract'}
              </button>
            </div>
          </form>

          {!user && (
            <p className="lp-tiny">Free during beta. No credit card required.</p>
          )}
        </div>

        {/* Recent extractions — inside hero, below the form */}
        {user && recentExtractions.length > 0 && (
          <div style={{ width: '100%', maxWidth: 680, marginTop: 44.97 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18.74 }}>
              <p className="lp-body-sm" style={{ color: '#18181B', fontWeight: 700 }}>Recent extractions</p>
              <button onClick={() => navigate('/history')} className="lp-btn-ghost" style={{ display: 'flex', alignItems: 'center', gap: 3.75 }}>
                View all <ArrowRight style={{ width: 12, height: 12 }} />
              </button>
            </div>

            <div className="hide-scrollbar" style={{ display: 'flex', gap: 14.99, overflowX: 'auto' }}>
              {recentExtractions.map((extraction, i) => (
                <button
                  key={extraction.id}
                  onClick={() => navigate(`/history/${extraction.id}`)}
                  style={{
                    flex: '0 0 auto',
                    width: 164,
                    background: '#FFFFFF',
                    border: '1px solid #E4E4E7',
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
                    e.currentTarget.style.boxShadow = 'rgba(0, 0, 0, 0.1) 0px 7px 24px';
                    e.currentTarget.style.transform = 'translateY(-2px)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.boxShadow = 'none';
                    e.currentTarget.style.transform = 'translateY(0)';
                  }}
                >
                  {extraction.thumbnailUrl ? (
                    <div style={{ height: 88, width: '100%', overflow: 'hidden', background: '#F4F4F5' }}>
                      <img
                        src={extraction.thumbnailUrl}
                        alt={extraction.domain}
                        style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top' }}
                      />
                    </div>
                  ) : (
                    <div style={{ height: 88, width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#F4F4F5' }}>
                      <Globe style={{ width: 22, height: 22, color: '#D4D4D8' }} />
                    </div>
                  )}
                  <div style={{ padding: '11.24px 14.99px' }}>
                    <p className="lp-body-sm" style={{ color: '#18181B', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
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




      {/* ═══════ Landing page sections — only for visitors ═══════ */}
      {!user && (
        <>
          {/* Capabilities */}
          <section className="lp-section lp-section--lg">
            <div ref={capRef} className="lp-container lp-reveal">
              <div style={{ textAlign: 'center', marginBottom: 44.97 }}>
                <p className="lp-section-label">What we extract</p>
                <h2 className="lp-section-heading">Six layers of design intelligence</h2>
              </div>

              <div className="lp-card-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))' }}>
                {CAPABILITIES.map(({ icon: Icon, label, desc }) => (
                  <div key={label}>
                    <Icon style={{ width: 22, height: 22, color: '#A1A1AA', marginBottom: 18.74, strokeWidth: 1.5 }} />
                    <h3 className="lp-body" style={{ fontWeight: 700, marginBottom: 7.5 }}>{label}</h3>
                    <p className="lp-body-sm">{desc}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* How it works */}
          <section className="lp-section lp-section--lg lp-section--surface">
            <div ref={stepsRef} className="lp-container lp-reveal">
              <div style={{ textAlign: 'center', marginBottom: 44.97 }}>
                <p className="lp-section-label">How it works</p>
                <h2 className="lp-section-heading">Three steps to a design blueprint</h2>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 44.97, maxWidth: 640, margin: '0 auto' }}>
                {STEPS.map(({ num, title, body }) => (
                  <div key={num} style={{ display: 'flex', gap: 22.49, alignItems: 'flex-start' }}>
                    <div className="lp-step-badge">{num}</div>
                    <div>
                      <h3 className="lp-h4" style={{ marginBottom: 7.5 }}>{title}</h3>
                      <p className="lp-body" style={{ color: '#71717A', lineHeight: 1.6 }}>{body}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Output preview */}
          <section className="lp-section lp-section--lg">
            <div ref={outputRef} className="lp-container lp-reveal">
              <div style={{ textAlign: 'center', marginBottom: 44.97 }}>
                <p className="lp-section-label">The output</p>
                <h2 className="lp-section-heading">One file. Every design decision.</h2>
                <p className="lp-hero-sub" style={{ maxWidth: 520, margin: '18.74px auto 0' }}>
                  A structured SKILL.md that any AI coding tool can consume -- Cursor, Claude Code, Copilot, Windsurf. Your design system, machine-readable.
                </p>
              </div>

              <div className="lp-mockup-frame" style={{ maxWidth: 720, margin: '0 auto' }}>
                <div className="lp-code-block" style={{ boxShadow: 'none', borderRadius: 0, border: 'none' }}>
                  <div className="lp-code-header">
                    <div style={{ display: 'flex', gap: 7.5 }}>
                      <div className="lp-code-dot" />
                      <div className="lp-code-dot" />
                      <div className="lp-code-dot" />
                    </div>
                    <span className="lp-code-filename">SKILL.md</span>
                  </div>
                  <div className="lp-code-body" style={{ padding: 29.98 }}>
                    <p className="lp-code-heading">## 1. Active Baseline Configuration</p>
                    <p style={{ paddingLeft: 18.74, marginTop: 7.5 }}>
                      <span className="lp-code-key">DESIGN_VARIANCE:</span> 0.3 <span className="lp-code-comment">-- conservative, brand-faithful</span>
                    </p>
                    <p style={{ paddingLeft: 18.74 }}>
                      <span className="lp-code-key">MOTION_INTENSITY:</span> 0.6 <span className="lp-code-comment">-- smooth, purposeful</span>
                    </p>
                    <p style={{ paddingLeft: 18.74 }}>
                      <span className="lp-code-key">VISUAL_DENSITY:</span> 0.4 <span className="lp-code-comment">-- generous whitespace</span>
                    </p>

                    <p className="lp-code-heading" style={{ marginTop: 22.49 }}>## 6. Component Library</p>
                    <p style={{ paddingLeft: 18.74, marginTop: 7.5 }}>### Primary Button</p>
                    <p style={{ paddingLeft: 18.74 }} className="lp-code-comment">background: #18181B;</p>
                    <p style={{ paddingLeft: 18.74 }} className="lp-code-comment">border-radius: 9999px;</p>
                    <p style={{ paddingLeft: 18.74 }} className="lp-code-comment">padding: 14.99px 22.49px;</p>
                    <p style={{ paddingLeft: 18.74 }} className="lp-code-comment">font-weight: 400;</p>
                    <p style={{ paddingLeft: 18.74 }} className="lp-code-comment">letter-spacing: -0.0125em;</p>
                    <p style={{ paddingLeft: 18.74 }} className="lp-code-comment">hover: glow shadow + scale(0.95);</p>

                    <p className="lp-code-heading" style={{ marginTop: 22.49 }}>## 7. Typography System</p>
                    <p style={{ paddingLeft: 18.74, marginTop: 7.5 }}>
                      <span className="lp-code-key">Display:</span> 65.6px / 400 / 1.0 / -0.02em
                    </p>
                    <p style={{ paddingLeft: 18.74 }}>
                      <span className="lp-code-key">H1:</span> 56.2px / 400 / 1.06 / -0.02em
                    </p>
                    <p style={{ paddingLeft: 18.74 }}>
                      <span className="lp-code-key">Body:</span> 15px / 400 / 1.4 / 0
                    </p>
                    <p style={{ paddingLeft: 18.74 }}>
                      <span className="lp-code-key">Mono:</span> 12px / 400 / 1.5 / -0.02em
                    </p>

                    <p className="lp-code-heading" style={{ marginTop: 22.49 }}>## 8. Color System</p>
                    <p style={{ paddingLeft: 18.74, marginTop: 7.5 }}>
                      <span className="lp-code-key">Canvas:</span> #FFFFFF
                    </p>
                    <p style={{ paddingLeft: 18.74 }}>
                      <span className="lp-code-key">Primary:</span> #18181B
                    </p>
                    <p style={{ paddingLeft: 18.74 }}>
                      <span className="lp-code-key">Secondary:</span> #71717A
                    </p>
                    <p style={{ paddingLeft: 18.74 }}>
                      <span className="lp-code-key">Border:</span> #E4E4E7
                    </p>
                    <p style={{ paddingLeft: 18.74 }} className="lp-code-comment">... 600+ lines of structured design data</p>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </>
      )}



      {/* ═══════ Final CTA ═══════ */}
      {!user && (
        <section className="lp-section lp-section--lg" style={{ background: 'var(--lp-canvas)' }}>
          <div ref={ctaRef} className="lp-container lp-reveal" style={{ textAlign: 'center' }}>
            <h2 className="lp-display-heading" style={{ marginBottom: 18.74 }}>
              Every site has a design system.<br />Now it's yours.
            </h2>
            <p className="lp-hero-sub" style={{ maxWidth: 440, margin: '0 auto 44.97px' }}>
              Takes less than a minute. No credit card required.
            </p>
            <button
              onClick={() => navigate('/signup')}
              className="lp-btn-primary"
            >
              Start extracting
              <ArrowRight style={{ width: 18, height: 18, marginLeft: 3.75 }} />
            </button>
          </div>
        </section>
      )}


      {/* ═══════ Footer ═══════ */}
      <footer style={{ borderTop: '1px solid #F4F4F5' }}>
        <div className="lp-container" style={{ padding: '44.97px 0', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span className="lp-tiny" style={{ color: '#D4D4D8' }}>Design Claw</span>
          <div style={{ display: 'flex', gap: 29.98 }}>
            <Link to="/terms" className="lp-btn-ghost" style={{ fontSize: 11.2 }}>Terms</Link>
            <Link to="/privacy" className="lp-btn-ghost" style={{ fontSize: 11.2 }}>Privacy</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
