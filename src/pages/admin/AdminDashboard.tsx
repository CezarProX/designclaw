import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, ArrowRight } from 'lucide-react';
import { apiFetch } from '@/lib/api';

interface Stats {
  readonly users: { readonly total: number };
  readonly extractions: {
    readonly total: number;
    readonly today: number;
    readonly last7Days: number;
    readonly errors: number;
    readonly successRate: number;
  };
}

interface RecentUser {
  readonly id: string;
  readonly email: string;
  readonly display_name: string;
  readonly role: string;
  readonly created_at: string;
  readonly extractionCount: number;
}

interface RecentExtraction {
  readonly id: string;
  readonly domain: string;
  readonly model: string;
  readonly status: string;
  readonly created_at: string;
  readonly userEmail: string;
}

export default function AdminDashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [recentUsers, setRecentUsers] = useState<readonly RecentUser[]>([]);
  const [recentExtractions, setRecentExtractions] = useState<readonly RecentExtraction[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const [statsRes, usersRes, extractionsRes] = await Promise.all([
          apiFetch('/api/admin/stats'),
          apiFetch('/api/admin/users?limit=5'),
          apiFetch('/api/admin/extractions?limit=8'),
        ]);
        if (statsRes.ok) setStats(await statsRes.json());
        if (usersRes.ok) setRecentUsers((await usersRes.json()).data ?? []);
        if (extractionsRes.ok) setRecentExtractions((await extractionsRes.json()).data ?? []);
      } catch (err) {
        console.error('[Admin] Dashboard load failed:', err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-gray-300" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-10 py-10">
      <div className="flex flex-col gap-12">
        {/* Header */}
        <div>
          <h1 className="text-sm font-semibold tracking-tight text-gray-900">Dashboard</h1>
          <p className="mt-0.5 text-xs font-normal tracking-tight text-gray-400">Platform overview</p>
        </div>

        {/* Metrics — no cards, just numbers breathing */}
        {stats && (
          <div className="grid grid-cols-2 gap-y-10 gap-x-16 lg:grid-cols-4">
            <Metric label="Users" value={stats.users.total} />
            <Metric label="Extractions" value={stats.extractions.total} />
            <Metric label="Success rate" value={`${stats.extractions.successRate}%`} />
            <Metric label="Errors" value={stats.extractions.errors} />
          </div>
        )}

        {/* Secondary metrics */}
        {stats && (
          <div className="flex gap-16 border-t border-gray-200/60 pt-10">
            <div>
              <p className="text-xs font-normal tracking-tight text-gray-400">Today</p>
              <p className="mt-1 text-2xl font-semibold tracking-tight text-gray-900">{stats.extractions.today}</p>
            </div>
            <div>
              <p className="text-xs font-normal tracking-tight text-gray-400">Last 7 days</p>
              <p className="mt-1 text-2xl font-semibold tracking-tight text-gray-900">{stats.extractions.last7Days}</p>
            </div>
          </div>
        )}

        {/* Recent Users */}
        <div className="border-t border-gray-200/60 pt-10">
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-sm font-semibold tracking-tight text-gray-900">Recent users</h2>
            <Link
              to="/admin/users"
              className="flex items-center gap-1 text-xs font-normal tracking-tight text-gray-400 hover:text-gray-600 transition-colors"
            >
              View all <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          <div className="divide-y divide-gray-100">
            {recentUsers.map((user) => (
              <div key={user.id} className="flex items-center justify-between py-2.5">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gray-100">
                    <span className="text-[10px] font-semibold text-gray-500">
                      {(user.display_name || user.email).charAt(0).toUpperCase()}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-normal tracking-tight text-gray-900">{user.email}</p>
                  </div>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <span className="text-xs font-normal tracking-tight text-gray-400">{user.extractionCount}</span>
                  {user.role === 'admin' && (
                    <span className="rounded-full bg-gray-900 px-1.5 py-0.5 text-[10px] font-medium text-white">admin</span>
                  )}
                  <span className="text-xs font-normal tracking-tight text-gray-300">
                    {formatRelative(user.created_at)}
                  </span>
                </div>
              </div>
            ))}
            {recentUsers.length === 0 && (
              <p className="py-8 text-sm font-normal tracking-tight text-gray-300">No users yet</p>
            )}
          </div>
        </div>

        {/* Recent Extractions */}
        <div className="border-t border-gray-200/60 pt-10">
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-sm font-semibold tracking-tight text-gray-900">Recent extractions</h2>
            <Link
              to="/admin/extractions"
              className="flex items-center gap-1 text-xs font-normal tracking-tight text-gray-400 hover:text-gray-600 transition-colors"
            >
              View all <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          <div className="divide-y divide-gray-100">
            {recentExtractions.map((ext) => (
              <div key={ext.id} className="flex items-center justify-between py-2.5">
                <div className="flex items-center gap-3 min-w-0">
                  <StatusDot status={ext.status} />
                  <span className="truncate text-sm font-normal tracking-tight text-gray-900">{ext.domain}</span>
                  <span className="text-xs font-normal tracking-tight text-gray-300">{ext.userEmail}</span>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <span className="text-[10px] font-normal tracking-tight text-gray-400 uppercase">{ext.model}</span>
                  <span className="text-xs font-normal tracking-tight text-gray-300">
                    {formatRelative(ext.created_at)}
                  </span>
                </div>
              </div>
            ))}
            {recentExtractions.length === 0 && (
              <p className="py-8 text-sm font-normal tracking-tight text-gray-300">No extractions yet</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string | number }) {
  return (
    <div>
      <p className="text-xs font-normal tracking-tight text-gray-400">{label}</p>
      <p className="mt-1 text-3xl font-semibold tracking-tight text-gray-900">{value}</p>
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

function formatRelative(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return 'now';
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d`;
  return new Date(iso).toLocaleDateString();
}
