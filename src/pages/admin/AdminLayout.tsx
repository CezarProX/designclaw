import { NavLink, Outlet, Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

const NAV_ITEMS = [
  { to: '/admin', label: 'Dashboard', end: true },
  { to: '/admin/users', label: 'Users', end: false },
  { to: '/admin/extractions', label: 'Extractions', end: false },
] as const;

export default function AdminLayout() {
  return (
    <div className="flex min-h-screen flex-col">
      {/* Header */}
      <header className="border-b border-gray-200">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-10 py-3.5">
          <div className="flex items-center gap-3">
            <Link to="/" className="text-gray-400 hover:text-gray-600 transition-colors">
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <span className="text-xs font-semibold tracking-tight uppercase text-gray-900">Admin</span>
          </div>

          <nav className="flex gap-1">
            {NAV_ITEMS.map(({ to, label, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `rounded-md px-2.5 py-1 text-xs font-medium tracking-tight transition-colors ${
                    isActive
                      ? 'bg-gray-900 text-white'
                      : 'text-gray-400 hover:text-gray-900'
                  }`
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      {/* Content */}
      <main className="flex-1">
        <Outlet />
      </main>
    </div>
  );
}
