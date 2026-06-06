import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, Search, ExternalLink } from 'lucide-react';
import { apiFetch } from '@/lib/api';

interface AdminExtraction {
  readonly id: string;
  readonly url: string;
  readonly domain: string;
  readonly model: string;
  readonly status: string;
  readonly created_at: string;
  readonly completed_at: string | null;
  readonly userEmail: string;
  readonly error: string | null;
}

export default function AdminExtractions() {
  const [extractions, setExtractions] = useState<readonly AdminExtraction[]>([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const limit = 25;

  useEffect(() => {
    loadExtractions();
  }, [page, statusFilter]);

  const loadExtractions = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(limit),
        ...(search ? { search } : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
      });
      const res = await apiFetch(`/api/admin/extractions?${params}`);
      if (res.ok) {
        const data = await res.json();
        setExtractions(data.data ?? []);
        setTotal(data.meta?.total ?? 0);
      }
    } catch (err) {
      console.error('[Admin] Extractions load failed:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = () => {
    setPage(1);
    loadExtractions();
  };

  const totalPages = Math.ceil(total / limit);

  return (
    <div className="mx-auto max-w-4xl px-10 py-10">
      <div className="flex flex-col gap-8">
        {/* Header */}
        <div>
          <h1 className="text-sm font-semibold tracking-tight text-gray-900">Extractions</h1>
          <p className="mt-0.5 text-xs font-normal tracking-tight text-gray-400">{total} total</p>
        </div>

        {/* Filters */}
        <div className="flex items-center justify-between gap-4">
          <div className="relative w-52">
            <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-300" />
            <input
              type="text"
              placeholder="Search domain..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
              className="w-full rounded-lg border border-gray-200 bg-white py-1.5 pl-8 pr-3 text-xs font-normal tracking-tight outline-none transition-all placeholder:text-gray-300 focus:border-gray-300 focus:ring-1 focus:ring-foreground/5"
            />
          </div>

          <div className="flex gap-0.5">
            {['', 'done', 'error', 'extracting'].map((status) => (
              <button
                key={status}
                onClick={() => { setStatusFilter(status); setPage(1); }}
                className={`rounded-md px-2 py-1 text-[10px] font-medium tracking-tight transition-colors ${
                  statusFilter === status
                    ? 'bg-gray-900 text-white'
                    : 'text-gray-400 hover:text-gray-900'
                }`}
              >
                {status || 'All'}
              </button>
            ))}
          </div>
        </div>

        {/* Table */}
        {loading ? (
          <div className="flex min-h-[60vh] items-center justify-center">
            <Loader2 className="h-5 w-5 animate-spin text-gray-300" />
          </div>
        ) : (
          <div>
            {/* Header */}
            <div className="flex items-center gap-4 border-b border-gray-200/60 pb-2">
              <span className="flex-1 text-[10px] font-medium tracking-wider uppercase text-gray-400">Domain</span>
              <span className="w-32 text-[10px] font-medium tracking-wider uppercase text-gray-400">User</span>
              <span className="w-16 text-center text-[10px] font-medium tracking-wider uppercase text-gray-400">Model</span>
              <span className="w-16 text-center text-[10px] font-medium tracking-wider uppercase text-gray-400">Status</span>
              <span className="w-20 text-right text-[10px] font-medium tracking-wider uppercase text-gray-400">Date</span>
              <span className="w-6" />
            </div>

            {/* Rows */}
            <div className="divide-y divide-gray-100">
              {extractions.map((ext) => (
                <div key={ext.id} className="flex items-center gap-4 py-2.5">
                  <div className="flex flex-1 items-center gap-2.5 min-w-0">
                    <StatusDot status={ext.status} />
                    <span className="truncate text-sm font-normal tracking-tight text-gray-900">{ext.domain}</span>
                  </div>
                  <div className="w-32">
                    <span className="truncate text-xs font-normal tracking-tight text-gray-400">{ext.userEmail}</span>
                  </div>
                  <div className="w-16 text-center">
                    <span className="text-[10px] font-normal tracking-tight text-gray-400 uppercase">{ext.model}</span>
                  </div>
                  <div className="w-16 text-center">
                    <StatusLabel status={ext.status} />
                  </div>
                  <div className="w-20 text-right">
                    <span className="text-xs font-normal tracking-tight text-gray-300">
                      {new Date(ext.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  <div className="w-6 flex justify-end">
                    {ext.status === 'done' && (
                      <Link
                        to={`/history/${ext.id}`}
                        className="text-gray-300 hover:text-gray-600 transition-colors"
                      >
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {extractions.length === 0 && (
              <p className="py-12 text-sm font-normal tracking-tight text-gray-300">
                {search || statusFilter ? 'No extractions match your filters' : 'No extractions yet'}
              </p>
            )}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-gray-200/60 pt-4">
            <span className="text-xs font-normal tracking-tight text-gray-300">
              {page} / {totalPages}
            </span>
            <div className="flex gap-1">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="rounded-md px-2.5 py-1 text-xs font-normal tracking-tight text-gray-500 transition-colors hover:text-gray-900 disabled:opacity-30 disabled:pointer-events-none"
              >
                Prev
              </button>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="rounded-md px-2.5 py-1 text-xs font-normal tracking-tight text-gray-500 transition-colors hover:text-gray-900 disabled:opacity-30 disabled:pointer-events-none"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function StatusDot({ status }: { status: string }) {
  const colors: Record<string, string> = {
    done: 'bg-emerald-500',
    error: 'bg-red-500',
    extracting: 'bg-blue-500',
    generating: 'bg-amber-500',
    pending: 'bg-gray-300',
  };
  return <div className={`h-1.5 w-1.5 shrink-0 rounded-full ${colors[status] ?? colors.pending}`} />;
}

function StatusLabel({ status }: { status: string }) {
  const styles: Record<string, string> = {
    done: 'text-emerald-600',
    error: 'text-red-500',
    extracting: 'text-blue-500',
    generating: 'text-amber-500',
    pending: 'text-gray-400',
  };
  return (
    <span className={`text-[10px] font-medium tracking-tight ${styles[status] ?? styles.pending}`}>
      {status}
    </span>
  );
}
