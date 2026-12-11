import { useEffect, useRef, useState } from 'react';
import { TransitionLink } from '@/components/TransitionLink';
import { Search, X, ArrowRight } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { ExtractionCard } from '@/components/ExtractionCard';
import { useAnimatedNavigate } from '@/hooks/use-animated-navigate';
import { useHistoryStore } from '@/stores/historyStore';
import '@/styles/history.css';

const SEARCH_DEBOUNCE_MS = 250;
const SKELETON_COUNT = 6;

/** Same nav behaviour as the landing: transparent, glass once the page scrolls. */
function useNavScroll() {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = ref.current;
    if (!nav) return;
    const onScroll = () => nav.classList.toggle('lp-nav--scrolled', window.scrollY > 40);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return ref;
}

export default function HistoryPage() {
  const navigate = useAnimatedNavigate();
  const navRef = useNavScroll();
  const {
    extractions,
    loading,
    pagination,
    searchQuery,
    fetchHistory,
    deleteExtraction,
    setSearchQuery,
  } = useHistoryStore();

  const [query, setQuery] = useState(searchQuery);
  const [loadedOnce, setLoadedOnce] = useState(false);

  // Search as you type; the first run loads page 1 with whatever was searched before
  useEffect(() => {
    const trimmed = query.trim();
    const timer = setTimeout(() => {
      setSearchQuery(trimmed);
      fetchHistory(1, trimmed).finally(() => setLoadedOnce(true));
    }, loadedOnce ? SEARCH_DEBOUNCE_MS : 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- loadedOnce only picks the delay
  }, [query, fetchHistory, setSearchQuery]);

  const searching = query.trim().length > 0;
  const showSkeleton = !loadedOnce || (loading && extractions.length === 0);
  const { total, page, totalPages } = pagination;

  return (
    <div className="lp-root lp-dark">
      <nav ref={navRef} className="lp-nav">
        <TransitionLink to="/" className="lp-nav-brand-link" aria-label="Design Claw home"><BrandLogo size="lg" /></TransitionLink>
        <div className="lp-nav-links">
          <button onClick={() => navigate('/')} className="lp-btn-ghost" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            New extraction <ArrowRight style={{ width: 13, height: 13 }} aria-hidden="true" />
          </button>
        </div>
      </nav>

      <main className="hx-main">
        <header className="hx-head">
          <div>
            <h1 className="hx-title">
              Extractions
              {loadedOnce && total > 0 && <span className="hx-count lp-gradient-text">{total}</span>}
            </h1>
            <p className="hx-sub">Every site you have turned into a design kit, kept on this computer.</p>
          </div>

          <label className="hx-search">
            <Search aria-hidden="true" />
            <input
              type="search"
              placeholder="Search by domain"
              aria-label="Search extractions by domain"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Escape') setQuery(''); }}
            />
            {searching && (
              <button type="button" className="hx-search-clear" onClick={() => setQuery('')} aria-label="Clear search">
                <X aria-hidden="true" />
              </button>
            )}
          </label>
        </header>

        {showSkeleton ? (
          <div className="hx-grid" aria-busy="true" aria-label="Loading extractions">
            {Array.from({ length: SKELETON_COUNT }).map((_, i) => (
              <div key={i} className="hx-card hx-skel">
                <div className="hx-thumb" />
                <div className="hx-info" style={{ display: 'block' }}>
                  <div className="hx-skel-line" style={{ width: '46%' }} />
                  <div className="hx-skel-line" style={{ width: '30%', marginTop: 10, height: 10 }} />
                </div>
              </div>
            ))}
          </div>
        ) : extractions.length === 0 ? (
          searching ? (
            <div className="hx-empty">
              <p className="hx-empty-title">Nothing matches “{query.trim()}”</p>
              <p className="hx-empty-sub">Search looks at the domain, for example linear.app.</p>
              <button onClick={() => setQuery('')} className="lp-btn-ghost">Clear search</button>
            </div>
          ) : (
            <div className="hx-empty">
              <p className="hx-empty-title">No extractions yet</p>
              <p className="hx-empty-sub">Paste a URL on the home page and its design kit will show up here.</p>
              <button onClick={() => navigate('/')} className="lp-btn-ghost" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                Extract a site <ArrowRight style={{ width: 13, height: 13 }} aria-hidden="true" />
              </button>
            </div>
          )
        ) : (
          <>
            <div className="hx-grid">
              {extractions.map((extraction, i) => (
                <ExtractionCard
                  key={extraction.id}
                  id={extraction.id}
                  domain={extraction.domain}
                  url={extraction.url}
                  model={extraction.model}
                  status={extraction.status}
                  createdAt={extraction.created_at}
                  thumbnailUrl={extraction.thumbnailUrl}
                  index={i}
                  onDelete={deleteExtraction}
                />
              ))}
            </div>

            {totalPages > 1 && (
              <nav className="hx-pager" aria-label="Pages">
                <button onClick={() => fetchHistory(page - 1)} disabled={page <= 1 || loading}>Previous</button>
                <span>{page} / {totalPages}</span>
                <button onClick={() => fetchHistory(page + 1)} disabled={page >= totalPages || loading}>Next</button>
              </nav>
            )}
          </>
        )}
      </main>
    </div>
  );
}
