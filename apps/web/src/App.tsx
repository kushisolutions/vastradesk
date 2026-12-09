import React, { useEffect, useState } from 'react';
import {
  ShoppingBag,
  ClipboardList,
  Tag,
  BarChart3,
  Moon,
  Sun,
  Wifi,
  ChevronDown,
  UserCog,
  LogOut,
  Sparkles,
  ShieldCheck,
  ArrowLeft,
  Loader2,
} from 'lucide-react';
import { LoginPage } from './pages/LoginPage';
import { PosPage } from './pages/PosPage';
import { OrdersPage } from './pages/OrdersPage';
import { RateCardPage } from './pages/RateCardPage';
import { ReportsPage } from './pages/ReportsPage';
import { PublicTrackPage } from './pages/PublicTrackPage';
import { SuperAdminPage } from './pages/SuperAdminPage';
import { ProfileModal } from './components/ProfileModal';
import { ToastContainer, toast } from './components/Toast';
import { apiFetch } from './lib/apiClient';

const StoreShell: React.FC<{
  user: any;
  tenant: any;
  dark: boolean;
  onToggleDark: () => void;
  currentPath: string;
  onNavigate: (path: string) => void;
  onBackToAdmin?: () => void;
  onUserUpdated: (u: any, t: any) => void;
  onLogout: () => void;
}> = ({
  user,
  tenant,
  dark,
  onToggleDark,
  currentPath,
  onNavigate,
  onBackToAdmin,
  onUserUpdated,
  onLogout,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [highlightOrderId, setHighlightOrderId] = useState<string | null>(null);

  const role = String(user?.role || '').trim().toUpperCase();
  const canViewReports = role === 'OWNER' || role === 'SUPER_ADMIN';

  const navItems = [
    { path: '/pos', label: 'Counter Billing', icon: ShoppingBag },
    { path: '/orders', label: 'Orders & Racks', icon: ClipboardList },
    { path: '/pricing', label: 'Services & Pricing', icon: Tag },
    ...(canViewReports
      ? [{ path: '/reports', label: 'Reports & Insights', icon: BarChart3 }]
      : []),
  ];

  const normalizedPath = currentPath === '/analytics' ? '/reports' : currentPath;
  const activePath = navItems.some((item) => item.path === normalizedPath)
    ? normalizedPath
    : '/pos';

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {role === 'SUPER_ADMIN' && onBackToAdmin && (
        <div className="bg-indigo-600 text-white px-4 py-2 text-xs flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <ShieldCheck className="w-4 h-4" />
            Super Admin Preview · Viewing {tenant?.name} ({tenant?.storeCode})
          </span>
          <button
            type="button"
            onClick={onBackToAdmin}
            className="px-3 py-1 rounded-lg bg-white/15 hover:bg-white/25 font-bold inline-flex items-center gap-1 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Admin Console
          </button>
        </div>
      )}

      <header className="sticky top-0 z-40 bg-white/90 dark:bg-slate-900/90 backdrop-blur border-b border-slate-200/80 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                {tenant?.name || 'VastraDesk'}
              </p>
              <p className="text-[11px] text-slate-500 truncate">
                {user?.name} · {tenant?.storeCode || role} · Powered by VastraDesk
              </p>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activePath === item.path;
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => onNavigate(item.path)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition ${
                    active
                      ? 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleDark}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              title="Toggle theme"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold">
              <Wifi className="w-3 h-3" />
              Online
            </span>

            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                className="pl-2.5 pr-2 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 inline-flex items-center gap-2 text-xs font-semibold"
              >
                <span className="w-6 h-6 rounded-lg bg-indigo-600 text-white font-bold flex items-center justify-center text-[11px]">
                  {(user?.name || 'U').slice(0, 1).toUpperCase()}
                </span>
                <span className="hidden sm:inline max-w-[90px] truncate">{user?.name}</span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>

              {menuOpen && (
                <div
                  onMouseLeave={() => setMenuOpen(false)}
                  className="absolute right-0 mt-2 w-56 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl py-1.5 z-50"
                >
                  <div className="px-3.5 py-2 border-b border-slate-100 dark:border-slate-800">
                    <p className="text-xs font-bold text-slate-900 dark:text-white">{user?.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {user?.phone} · {role}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setProfileOpen(true);
                    }}
                    className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2"
                  >
                    <UserCog className="w-4 h-4 text-indigo-600" />
                    {role === 'OWNER'
                      ? 'Profile, Store UPI & Staff'
                      : 'Profile & Change Password'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onLogout();
                    }}
                    className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-2"
                  >
                    <LogOut className="w-4 h-4" />
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="flex md:hidden items-center gap-1 px-4 py-2 border-t border-slate-100 dark:border-slate-800 overflow-x-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activePath === item.path;
            return (
              <button
                key={item.path}
                type="button"
                onClick={() => onNavigate(item.path)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 ${
                  active
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </header>

      <main>
        {activePath === '/orders' ? (
          <OrdersPage tenant={tenant} highlightOrderId={highlightOrderId} />
        ) : activePath === '/pricing' ? (
          <RateCardPage />
        ) : activePath === '/reports' && canViewReports ? (
          <ReportsPage tenant={tenant} onNavigate={onNavigate} />
        ) : (
          <PosPage
            tenant={tenant}
            onOrderCreatedRedirect={(created) => {
              setHighlightOrderId(created?.id || null);
              onNavigate('/orders');
            }}
          />
        )}
      </main>

      <ProfileModal
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        user={user}
        tenant={tenant}
        onUpdated={onUserUpdated}
      />
    </div>
  );
};

export const App: React.FC = () => {
  const [pathname, setPathname] = useState<string>(() => window.location.pathname || '/');
  const [dark, setDark] = useState(false);

  const [authChecked, setAuthChecked] = useState(false);
  const [user, setUser] = useState<any | null>(null);
  const [tenant, setTenant] = useState<any | null>(null);
  const [isAdminPreview, setIsAdminPreview] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);

  const navigate = (nextPath: string) => {
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setPathname(nextPath);
  };

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname || '/');
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (pathname.startsWith('/track/')) {
      setAuthChecked(true);
      return;
    }

    if (user) {
      setAuthChecked(true);
      return;
    }

    let mounted = true;
    setAuthChecked(false);
    apiFetch('/api/v1/auth/me')
      .then((res) => {
        if (!mounted) return;
        const data = res?.data || res;
        if (data?.user) {
          setUser(data.user);
          setTenant(data.tenant || null);
          setIsAdminPreview(Boolean(data.isAdminPreview));
        } else {
          setUser(null);
          setTenant(null);
          setIsAdminPreview(false);
        }
      })
      .catch(() => {
        if (!mounted) return;
        setUser(null);
        setTenant(null);
        setIsAdminPreview(false);
      })
      .finally(() => {
        if (mounted) setAuthChecked(true);
      });

    return () => {
      mounted = false;
    };
  }, [pathname, user]);

  const role = String(user?.role || '').trim().toUpperCase();

  useEffect(() => {
    if (!authChecked || !user || pathname.startsWith('/track/')) return;
    if (role === 'SUPER_ADMIN' && !isAdminPreview && pathname !== '/admin') {
      navigate('/admin');
    } else if (
      role !== 'SUPER_ADMIN' &&
      (pathname === '/admin' || pathname === '/login' || pathname === '/')
    ) {
      navigate('/pos');
    }
  }, [authChecked, user, role, isAdminPreview, pathname]);

  const handleLoginSuccess = (rawPayload: any) => {
    const payload = rawPayload?.data || rawPayload;
    const nextUser = payload?.user || null;
    const nextRole = String(nextUser?.role || '').trim().toUpperCase();

    setUser(nextUser);
    setTenant(nextRole === 'SUPER_ADMIN' ? null : payload?.tenant || null);
    setIsAdminPreview(false);
    setAuthChecked(true);

    toast.success('Signed In', `Welcome back, ${nextUser?.name || 'User'}.`);
    navigate(nextRole === 'SUPER_ADMIN' ? '/admin' : '/pos');
  };

  const handleLogout = async () => {
    await apiFetch('/api/v1/auth/logout', { method: 'POST' }).catch(() => {});
    setUser(null);
    setTenant(null);
    setIsAdminPreview(false);
    toast.success('Signed Out', 'You have been signed out safely.');
    navigate('/login');
  };

  const handleAdminSwitchToStore = async (tenantId: string) => {
    const res = await apiFetch(`/api/v1/auth/switch-store/${tenantId}`, {
      method: 'POST',
    });
    const data = res?.data || res;
    if (data?.tenant) {
      setTenant(data.tenant);
      setIsAdminPreview(true);
      toast.success('Store Portal Opened', `Previewing ${data.tenant.name} (${data.tenant.storeCode}).`);
      navigate('/pos');
    }
  };

  const handleBackToAdminConsole = async () => {
    await apiFetch('/api/v1/auth/exit-store', { method: 'POST' }).catch(() => {});
    setTenant(null);
    setIsAdminPreview(false);
    navigate('/admin');
  };

  let screen: React.ReactNode;

  if (pathname.startsWith('/track/')) {
    const trackToken = pathname.replace(/^\/track\//, '').split('/')[0];
    screen = <PublicTrackPage token={trackToken} onNavigate={navigate} />;
  } else if (!authChecked) {
    screen = (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-7 h-7 animate-spin text-indigo-600" />
        <p className="text-xs font-semibold text-slate-500">Loading VastraDesk...</p>
      </div>
    );
  } else if (!user) {
    screen = <LoginPage onLoginSuccess={handleLoginSuccess} />;
  } else if (role === 'SUPER_ADMIN' && !isAdminPreview) {
    screen = (
      <SuperAdminPage
        user={user}
        dark={dark}
        onToggleDark={() => setDark((d) => !d)}
        onUserUpdated={(nextU) => setUser(nextU)}
        onSwitchToStore={handleAdminSwitchToStore}
        onLogout={handleLogout}
      />
    );
  } else {
    screen = (
      <StoreShell
        user={user}
        tenant={tenant}
        dark={dark}
        onToggleDark={() => setDark((d) => !d)}
        currentPath={pathname}
        onNavigate={navigate}
        onBackToAdmin={role === 'SUPER_ADMIN' ? handleBackToAdminConsole : undefined}
        onUserUpdated={(nextU, nextT) => {
          setUser(nextU);
          if (role !== 'SUPER_ADMIN') {
            setTenant(nextT);
          }
        }}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <>
      <ToastContainer />
      {screen}
    </>
  );
};

export default App;