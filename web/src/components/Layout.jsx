import { Suspense, useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { Bell, ChartColumn, LayoutDashboard, LogOut, Menu, Package, Receipt, ScanLine, ShoppingCart, Users, X } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { useAlerts } from '../context/AlertsContext';
import { useCart } from '../context/CartContext';
import { Button, PageLoader, cx } from './ui';

export function Logo({ className, light = false }) {
  return (
    <span className={cx('inline-flex items-center gap-2.5', className)}>
      <img src="/favicon.svg" alt="" width={32} height={32} className="rounded-lg" />
      <span className={cx('text-lg font-semibold tracking-tight', light ? 'text-white' : 'text-slate-900')}>StockWise</span>
    </span>
  );
}

function NavItem({ to, label, icon: Icon, end, badge, badgeTone, onNavigate }) {
  return (
    <NavLink
      to={to}
      end={end}
      onClick={onNavigate}
      className={({ isActive }) =>
        cx(
          'group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150',
          isActive ? 'bg-white/10 text-white' : 'text-slate-400 hover:bg-white/5 hover:text-white',
        )
      }
    >
      {({ isActive }) => (
        <>
          <Icon className={cx('size-[18px] shrink-0', isActive ? 'text-emerald-400' : 'text-slate-500 group-hover:text-slate-300')} aria-hidden />
          <span className="flex-1">{label}</span>
          {badge > 0 && (
            <span
              className={cx(
                'tabular min-w-5 rounded-full px-1.5 py-0.5 text-center text-xs font-semibold',
                badgeTone === 'red' ? 'bg-red-500 text-white' : badgeTone === 'amber' ? 'bg-amber-400 text-amber-950' : 'bg-emerald-500 text-white',
              )}
            >
              {badge}
            </span>
          )}
        </>
      )}
    </NavLink>
  );
}

function Sidebar({ onNavigate }) {
  const { user, isAdmin, logout } = useAuth();
  const { counts } = useAlerts();
  const { units } = useCart();

  const items = [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/inventory', label: 'Inventory', icon: Package },
    { to: '/scan', label: 'Scan', icon: ScanLine },
    { to: '/pos', label: 'New sale', icon: ShoppingCart, badge: units },
    { to: '/sales', label: 'Sales', icon: Receipt },
    { to: '/reports', label: 'Reports', icon: ChartColumn },
    { to: '/alerts', label: 'Alerts', icon: Bell, badge: counts.total, badgeTone: counts.out > 0 ? 'red' : 'amber' },
    ...(isAdmin ? [{ to: '/users', label: 'Users', icon: Users }] : []),
  ];

  return (
    <div className="flex h-full flex-col bg-slate-900">
      <div className="flex h-16 items-center px-5">
        <Logo light />
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Main">
        {items.map((item) => (
          <NavItem key={item.to} {...item} onNavigate={onNavigate} />
        ))}
      </nav>
      <div className="border-t border-white/10 p-3">
        <div className="flex items-center gap-3 rounded-lg px-2 py-2">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-emerald-600 text-sm font-semibold text-white" aria-hidden>
            {user.name.slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-white">{user.name}</p>
            <p className="text-xs capitalize text-slate-400">{user.role}</p>
          </div>
          <button
            type="button"
            onClick={logout}
            className="grid size-9 cursor-pointer place-items-center rounded-lg text-slate-400 transition-colors duration-150 hover:bg-white/10 hover:text-white"
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut className="size-[18px]" aria-hidden />
          </button>
        </div>
      </div>
    </div>
  );
}

export default function Layout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { counts, loaded } = useAlerts();
  const location = useLocation();
  const navigate = useNavigate();

  // Close the mobile menu on navigation
  useEffect(() => setMenuOpen(false), [location.pathname]);

  // One low-stock reminder per sign-in
  useEffect(() => {
    if (!loaded || counts.total === 0 || sessionStorage.getItem('stockwise_alert_toast')) return;
    sessionStorage.setItem('stockwise_alert_toast', '1');
    const parts = [counts.out && `${counts.out} out of stock`, counts.low && `${counts.low} running low`].filter(Boolean);
    toast.warning(`${counts.total} product${counts.total === 1 ? ' needs' : 's need'} restocking`, {
      description: parts.join(' · '),
      action: { label: 'View', onClick: () => navigate('/alerts') },
      duration: 8000,
    });
  }, [loaded, counts, navigate]);

  return (
    <div className="min-h-dvh">
      {/* Desktop sidebar */}
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">
        <Sidebar />
      </aside>

      {/* Mobile top bar + drawer */}
      <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 lg:hidden">
        <Button variant="ghost" size="icon" className="-ml-2" onClick={() => setMenuOpen(true)} aria-label="Open menu" aria-expanded={menuOpen}>
          <Menu className="size-5" aria-hidden />
        </Button>
        <Logo />
        <Button variant="ghost" size="icon" className="-mr-2" onClick={() => navigate('/scan')} aria-label="Scan a QR code">
          <ScanLine className="size-5" aria-hidden />
        </Button>
      </header>
      {menuOpen && (
        <div className="no-print fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" className="absolute inset-0 bg-slate-900/50" onClick={() => setMenuOpen(false)} aria-label="Close menu" />
          <div className="absolute inset-y-0 left-0 w-72 max-w-[85vw]">
            <Sidebar onNavigate={() => setMenuOpen(false)} />
            <Button variant="ghost" size="icon" className="absolute right-2 top-3 text-slate-400 hover:bg-white/10 hover:text-white" onClick={() => setMenuOpen(false)} aria-label="Close menu">
              <X className="size-5" aria-hidden />
            </Button>
          </div>
        </div>
      )}

      <main className="lg:pl-64 print:pl-0">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Suspense fallback={<PageLoader />}>
            <Outlet />
          </Suspense>
        </div>
      </main>
    </div>
  );
}
