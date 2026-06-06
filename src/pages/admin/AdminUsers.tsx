import { useEffect, useState } from 'react';
import { Loader2, Search } from 'lucide-react';
import { apiFetch } from '@/lib/api';

interface AdminUser {
  readonly id: string;
  readonly email: string;
  readonly display_name: string;
  readonly avatar_url: string;
  readonly role: string;
  readonly created_at: string;
  readonly extractionCount: number;
}

export default function AdminUsers() {
  const [users, setUsers] = useState<readonly AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');

  useEffect(() => {
    const load = async () => {
      try {
        const res = await apiFetch('/api/admin/users?limit=100');
        if (res.ok) {
          const data = await res.json();
          setUsers(data.data ?? []);
          setTotal(data.meta?.total ?? 0);
        }
      } catch (err) {
        console.error('[Admin] Users load failed:', err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const filtered = search
    ? users.filter(
        (u) =>
          u.email.toLowerCase().includes(search.toLowerCase()) ||
          u.display_name.toLowerCase().includes(search.toLowerCase()),
      )
    : users;

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-gray-300" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-10 py-10">
      <div className="flex flex-col gap-8">
        {/* Header */}
        <div className="flex items-end justify-between">
          <div>
            <h1 className="text-sm font-semibold tracking-tight text-gray-900">Users</h1>
            <p className="mt-0.5 text-xs font-normal tracking-tight text-gray-400">{total} registered</p>
          </div>
          <div className="relative w-52">
            <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-300" />
            <input
              type="text"
              placeholder="Search..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-lg border border-gray-200 bg-white py-1.5 pl-8 pr-3 text-xs font-normal tracking-tight outline-none transition-all placeholder:text-gray-300 focus:border-gray-300 focus:ring-1 focus:ring-foreground/5"
            />
          </div>
        </div>

        {/* Table header */}
        <div>
          <div className="flex items-center gap-4 border-b border-gray-200/60 pb-2">
            <span className="flex-1 text-[10px] font-medium tracking-wider uppercase text-gray-400">User</span>
            <span className="w-16 text-right text-[10px] font-medium tracking-wider uppercase text-gray-400">Role</span>
            <span className="w-20 text-right text-[10px] font-medium tracking-wider uppercase text-gray-400">Extractions</span>
            <span className="w-20 text-right text-[10px] font-medium tracking-wider uppercase text-gray-400">Joined</span>
          </div>

          {/* Rows */}
          <div className="divide-y divide-gray-100">
            {filtered.map((user) => (
              <div key={user.id} className="flex items-center gap-4 py-3">
                <div className="flex flex-1 items-center gap-3 min-w-0">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gray-100 overflow-hidden">
                    {user.avatar_url ? (
                      <img src={user.avatar_url} alt="" className="h-7 w-7 rounded-full" />
                    ) : (
                      <span className="text-[10px] font-semibold text-gray-500">
                        {(user.display_name || user.email).charAt(0).toUpperCase()}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-normal tracking-tight text-gray-900">
                      {user.display_name || user.email.split('@')[0]}
                    </p>
                    <p className="truncate text-xs font-normal tracking-tight text-gray-400">{user.email}</p>
                  </div>
                </div>
                <div className="w-16 text-right">
                  {user.role === 'admin' ? (
                    <span className="rounded-full bg-gray-900 px-1.5 py-0.5 text-[10px] font-medium text-white">admin</span>
                  ) : (
                    <span className="text-xs font-normal tracking-tight text-gray-400">user</span>
                  )}
                </div>
                <div className="w-20 text-right">
                  <span className="text-sm font-normal tracking-tight text-gray-900">{user.extractionCount}</span>
                </div>
                <div className="w-20 text-right">
                  <span className="text-xs font-normal tracking-tight text-gray-300">
                    {new Date(user.created_at).toLocaleDateString()}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {filtered.length === 0 && (
            <p className="py-12 text-sm font-normal tracking-tight text-gray-300">
              {search ? 'No users match your search' : 'No users yet'}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
