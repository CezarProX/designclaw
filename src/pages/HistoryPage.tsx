import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Search } from 'lucide-react';
import { ExtractionCard } from '@/components/ExtractionCard';
import { useHistoryStore } from '@/stores/historyStore';

export default function HistoryPage() {
  const navigate = useNavigate();
  const {
    extractions,
    loading,
    pagination,
    searchQuery,
    fetchHistory,
    deleteExtraction,
    setSearchQuery,
  } = useHistoryStore();

  const [localSearch, setLocalSearch] = useState(searchQuery);

  useEffect(() => {
    fetchHistory(1);
  }, [fetchHistory]);

  const handleSearch = () => {
    setSearchQuery(localSearch);
    fetchHistory(1, localSearch);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleSearch();
  };

  return (
    <div className="lp-root" style={{ minHeight: '100vh' }}>
      {/* Nav — matches landing page nav */}
      <nav style={{
        position: 'sticky',
        top: 0,
        zIndex: 50,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        height: 72,
        padding: '0 44.97px',
        background: 'rgba(255,255,255,0.85)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
        borderBottom: '1px solid #F4F4F5',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 18.74 }}>
          <button
            onClick={() => navigate('/')}
            style={{
              width: 32, height: 32, borderRadius: 9999,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              border: '1px solid #E4E4E7', background: '#FFFFFF', cursor: 'pointer',
              color: '#71717A', transition: 'background 0.15s ease, border-color 0.15s ease',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = '#FAFAFA'; e.currentTarget.style.borderColor = '#D4D4D8'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = '#FFFFFF'; e.currentTarget.style.borderColor = '#E4E4E7'; }}
          >
            <ArrowLeft style={{ width: 14, height: 14 }} />
          </button>
          <Link to="/" className="lp-nav-brand" style={{ textDecoration: 'none' }}>Design Claw</Link>
        </div>

        {/* Search */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 7.5 }}>
          <div style={{
            display: 'flex', alignItems: 'center', gap: 7.5,
            border: '1px solid #E4E4E7', borderRadius: 9999,
            padding: '0 14.99px', height: 38,
            background: '#FFFFFF',
            transition: 'border-color 0.15s ease, box-shadow 0.2s ease',
          }}
          onFocus={(e) => { e.currentTarget.style.borderColor = '#A1A1AA'; e.currentTarget.style.boxShadow = '0 0 0 3px rgba(24,24,27,0.04)'; }}
          onBlur={(e) => { e.currentTarget.style.borderColor = '#E4E4E7'; e.currentTarget.style.boxShadow = 'none'; }}
          >
            <Search style={{ width: 14, height: 14, color: '#A1A1AA', flexShrink: 0 }} />
            <input
              placeholder="Search by domain..."
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              onKeyDown={handleKeyDown}
              style={{
                border: 'none', outline: 'none', background: 'transparent',
                fontSize: 13.12, letterSpacing: '-0.0125em', color: '#18181B',
                width: 180,
                fontFamily: 'inherit',
              }}
            />
          </div>
          <button onClick={handleSearch} className="lp-btn-primary lp-btn-primary--sm" style={{ padding: '8px 16px', fontSize: 13.12 }}>
            Search
          </button>
        </div>
      </nav>

      {/* Content */}
      <main style={{ maxWidth: 1080, margin: '0 auto', padding: '44.97px' }}>
        {/* Page title */}
        <div style={{ marginBottom: 29.98 }}>
          <h1 style={{ fontSize: 30, fontWeight: 400, letterSpacing: '-0.02em', lineHeight: 1.25, color: '#18181B' }}>
            Extractions
          </h1>
          {pagination.total > 0 && (
            <p style={{ fontSize: 13.12, letterSpacing: '-0.0125em', color: '#A1A1AA', marginTop: 7.5 }}>
              {pagination.total} extraction{pagination.total !== 1 ? 's' : ''}
            </p>
          )}
        </div>

        {loading && extractions.length === 0 ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 18.74 }}>
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} style={{
                height: 240, borderRadius: 16, background: '#F4F4F5',
                animation: 'pulse 1.5s ease-in-out infinite',
              }} />
            ))}
          </div>
        ) : extractions.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '104.94px 0' }}>
            <p style={{ fontSize: 15, fontWeight: 700, letterSpacing: '-0.01em', color: '#18181B', marginBottom: 7.5 }}>
              No extractions yet
            </p>
            <p style={{ fontSize: 13.12, letterSpacing: '-0.0125em', color: '#71717A', marginBottom: 29.98 }}>
              Paste a URL on the home page to get started.
            </p>
            <button onClick={() => navigate('/')} className="lp-btn-primary lp-btn-primary--sm">
              Go home
            </button>
          </div>
        ) : (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 18.74 }}>
              {extractions.map((extraction) => (
                <ExtractionCard
                  key={extraction.id}
                  id={extraction.id}
                  domain={extraction.domain}
                  url={extraction.url}
                  model={extraction.model}
                  status={extraction.status}
                  createdAt={extraction.created_at}
                  thumbnailUrl={extraction.thumbnailUrl}
                  onDelete={deleteExtraction}
                />
              ))}
            </div>

            {/* Pagination */}
            {pagination.totalPages > 1 && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 11.24, marginTop: 44.97 }}>
                <button
                  onClick={() => fetchHistory(pagination.page - 1)}
                  disabled={pagination.page <= 1}
                  className="lp-btn-tertiary"
                  style={{ padding: '7.5px 14.99px', fontSize: 13.12, opacity: pagination.page <= 1 ? 0.35 : 1 }}
                >
                  Previous
                </button>
                <span style={{
                  fontFamily: 'var(--lp-mono, ui-monospace, monospace)',
                  fontSize: 11.2, color: '#A1A1AA', letterSpacing: '-0.02em',
                  padding: '0 11.24px',
                }}>
                  {pagination.page} / {pagination.totalPages}
                </span>
                <button
                  onClick={() => fetchHistory(pagination.page + 1)}
                  disabled={pagination.page >= pagination.totalPages}
                  className="lp-btn-tertiary"
                  style={{ padding: '7.5px 14.99px', fontSize: 13.12, opacity: pagination.page >= pagination.totalPages ? 0.35 : 1 }}
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
