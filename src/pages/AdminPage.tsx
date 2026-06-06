import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Users, FileText, AlertTriangle, CheckCircle, Loader2 } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';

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

interface AdminUser {
  readonly id: string;
  readonly email: string;
  readonly display_name: string;
  readonly role: string;
  readonly created_at: string;
  readonly extractionCount: number;
}

interface AdminExtraction {
  readonly id: string;
  readonly url: string;
  readonly domain: string;
  readonly model: string;
  readonly status: string;
  readonly created_at: string;
  readonly userEmail: string;
  readonly error: string | null;
}

export default function AdminPage() {
  const { profile } = useAuthStore();
  const [stats, setStats] = useState<Stats | null>(null);
  const [users, setUsers] = useState<readonly AdminUser[]>([]);
  const [extractions, setExtractions] = useState<readonly AdminExtraction[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'overview' | 'users' | 'extractions'>('overview');

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [statsRes, usersRes, extractionsRes] = await Promise.all([
        apiFetch('/api/admin/stats'),
        apiFetch('/api/admin/users?limit=50'),
        apiFetch('/api/admin/extractions?limit=50'),
      ]);

      if (statsRes.ok) setStats(await statsRes.json());
      if (usersRes.ok) {
        const data = await usersRes.json();
        setUsers(data.data ?? []);
      }
      if (extractionsRes.ok) {
        const data = await extractionsRes.json();
        setExtractions(data.data ?? []);
      }
    } catch (err) {
      console.error('[Admin] Failed to load data:', err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
      </div>
    );
  }

  return (
    <div className="page-transition flex min-h-screen flex-col bg-gray-50/50">
      {/* Header */}
      <header className="flex items-center justify-between border-b border-gray-200 bg-white px-6 py-3.5">
        <div className="flex items-center gap-3">
          <Link to="/" className="text-gray-400 hover:text-gray-600 transition-colors">
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <span className="text-xs font-semibold tracking-tight uppercase text-gray-900">Admin</span>
        </div>
        <span className="text-xs font-normal tracking-tight text-gray-500">{profile?.email}</span>
      </header>

      <main className="mx-auto w-full max-w-5xl px-6 py-8">
        <div className="stagger-children flex flex-col gap-8">
          {/* Stats Cards */}
          {stats && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <StatCard
                icon={<Users className="h-4 w-4" />}
                label="Total Users"
                value={stats.users.total}
              />
              <StatCard
                icon={<FileText className="h-4 w-4" />}
                label="Total Extractions"
                value={stats.extractions.total}
              />
              <StatCard
                icon={<CheckCircle className="h-4 w-4" />}
                label="Success Rate"
                value={`${stats.extractions.successRate}%`}
              />
              <StatCard
                icon={<AlertTriangle className="h-4 w-4" />}
                label="Errors"
                value={stats.extractions.errors}
              />
            </div>
          )}

          {/* Secondary Stats */}
          {stats && (
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-gray-200 bg-white p-4">
                <p className="text-xs font-normal tracking-tight text-gray-500">Today</p>
                <p className="mt-1 text-2xl font-semibold tracking-tight text-gray-900">{stats.extractions.today}</p>
              </div>
              <div className="rounded-xl border border-gray-200 bg-white p-4">
                <p className="text-xs font-normal tracking-tight text-gray-500">Last 7 Days</p>
                <p className="mt-1 text-2xl font-semibold tracking-tight text-gray-900">{stats.extractions.last7Days}</p>
              </div>
            </div>
          )}

          {/* Tabs */}
          <div className="flex gap-1 rounded-lg border border-gray-200 bg-white p-1">
            {(['overview', 'users', 'extractions'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium tracking-tight transition-colors ${
                  activeTab === tab
                    ? 'bg-gray-900 text-white'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                {tab.charAt(0).toUpperCase() + tab.slice(1)}
              </button>
            ))}
          </div>

          {/* Tab Content */}
          {activeTab === 'users' && (
            <div className="rounded-xl border border-gray-200 bg-white">
              <div className="border-b border-gray-100 px-4 py-3">
                <h2 className="text-sm font-semibold tracking-tight text-gray-900">Users ({users.length})</h2>
              </div>
              <div className="divide-y divide-gray-100">
                {users.map((user) => (
                  <div key={user.id} className="flex items-center justify-between px-4 py-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gray-100">
                        <span className="text-xs font-semibold text-gray-600">
                          {(user.display_name || user.email).charAt(0).toUpperCase()}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium tracking-tight text-gray-900">{user.display_name || 'No name'}</p>
                        <p className="truncate text-xs font-normal tracking-tight text-gray-500">{user.email}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      <span className="text-xs font-normal tracking-tight text-gray-500">{user.extractionCount} extractions</span>
                      {user.role === 'admin' && (
                        <span className="rounded-full bg-gray-900 px-2 py-0.5 text-xs font-medium text-white">admin</span>
                      )}
                    </div>
                  </div>
                ))}
                {users.length === 0 && (
                  <p className="px-4 py-8 text-center text-sm font-normal tracking-tight text-gray-400">No users yet</p>
                )}
              </div>
            </div>
          )}

          {activeTab === 'extractions' && (
            <div className="rounded-xl border border-gray-200 bg-white">
              <div className="border-b border-gray-100 px-4 py-3">
                <h2 className="text-sm font-semibold tracking-tight text-gray-900">Extractions ({extractions.length})</h2>
              </div>
              <div className="divide-y divide-gray-100">
                {extractions.map((ext) => (
                  <div key={ext.id} className="flex items-center justify-between px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium tracking-tight text-gray-900">{ext.domain}</p>
                      <p className="truncate text-xs font-normal tracking-tight text-gray-500">{ext.userEmail}</p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-xs font-normal tracking-tight text-gray-400">
                        {ext.model}
                      </span>
                      <StatusBadge status={ext.status} />
                      <span className="text-xs font-normal tracking-tight text-gray-400">
                        {new Date(ext.created_at).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                ))}
                {extractions.length === 0 && (
                  <p className="px-4 py-8 text-center text-sm font-normal tracking-tight text-gray-400">No extractions yet</p>
                )}
              </div>
            </div>
          )}

          {activeTab === 'overview' && (
            <div className="flex flex-col gap-6">
              {/* Recent Users */}
              <div className="rounded-xl border border-gray-200 bg-white">
                <div className="border-b border-gray-100 px-4 py-3">
                  <h2 className="text-sm font-semibold tracking-tight text-gray-900">Recent Users</h2>
                </div>
                <div className="divide-y divide-gray-100">
                  {users.slice(0, 5).map((user) => (
                    <div key={user.id} className="flex items-center justify-between px-4 py-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gray-100">
                          <span className="text-xs font-semibold text-gray-600">
                            {(user.display_name || user.email).charAt(0).toUpperCase()}
                          </span>
                        </div>
                        <span className="truncate text-sm font-normal tracking-tight text-gray-700">{user.email}</span>
                      </div>
                      <span className="text-xs font-normal tracking-tight text-gray-400">
                        {new Date(user.created_at).toLocaleDateString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Recent Extractions */}
              <div className="rounded-xl border border-gray-200 bg-white">
                <div className="border-b border-gray-100 px-4 py-3">
                  <h2 className="text-sm font-semibold tracking-tight text-gray-900">Recent Extractions</h2>
                </div>
                <div className="divide-y divide-gray-100">
                  {extractions.slice(0, 10).map((ext) => (
                    <div key={ext.id} className="flex items-center justify-between px-4 py-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <StatusDot status={ext.status} />
                        <span className="truncate text-sm font-normal tracking-tight text-gray-700">{ext.domain}</span>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-xs font-normal tracking-tight text-gray-400">{ext.model}</span>
                        <span className="text-xs font-normal tracking-tight text-gray-400">
                          {new Date(ext.created_at).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function StatCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: string | number }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4">
      <div className="flex items-center gap-2 text-gray-400">
        {icon}
        <span className="text-xs font-normal tracking-tight text-gray-500">{label}</span>
      </div>
      <p className="mt-2 text-2xl font-semibold tracking-tight text-gray-900">{value}</p>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    done: 'bg-emerald-50 text-emerald-700',
    error: 'bg-red-50 text-red-700',
    extracting: 'bg-blue-50 text-blue-700',
    generating: 'bg-amber-50 text-amber-700',
    pending: 'bg-gray-50 text-gray-600',
  };

  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${styles[status] ?? styles.pending}`}>
      {status}
    </span>
  );
}

function StatusDot({ status }: { status: string }) {
  const colors: Record<string, string> = {
    done: 'bg-emerald-500',
    error: 'bg-red-500',
    extracting: 'bg-blue-500',
    generating: 'bg-amber-500',
    pending: 'bg-gray-400',
  };

  return <div className={`h-2 w-2 shrink-0 rounded-full ${colors[status] ?? colors.pending}`} />;
}
