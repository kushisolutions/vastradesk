import React, { useCallback, useEffect, useState } from 'react';
import {
  StoreHeader,
  PortalRoute,
  ProfileMenuAction,
} from './components/StoreHeader';
import {
  ProfileSettingsModal,
  SettingsSection,
} from './components/ProfileSettingsModal';
import { PosPage } from './pages/PosPage';
import { OrdersPage, OrderStatusFilter } from './pages/OrdersPage';
import { ServicesPricingPage } from './pages/ServicesPricingPage';
import { ReportsPage } from './pages/ReportsPage';
import { LoginPage } from './pages/LoginPage';
import { PublicSitePage } from './pages/PublicSitePage';
import { PublicTrackPage } from './pages/PublicTrackPage';
import { SuperAdminPage } from './pages/SuperAdminPage';
import { ToastContainer } from './components/Toast';
import { apiFetch } from './lib/apiClient';
import { useTheme } from './lib/useTheme';
import { Loader2 } from 'lucide-react';

interface TenantSettings {
  id?: string;
  name?: string;
  storeCode?: string;
  staffName?: string;
  upiId?: string;
  address?: string;
  phone?: string;
  expressFee?: number;
  gstEnabled?: boolean;
  gstin?: string;
  gstRate?: number;
  gstInclusive?: boolean;
}

const DEFAULT_TENANT: TenantSettings = {
  name: 'VastraDesk Store',
  storeCode: '',
  expressFee: 0,
  gstEnabled: false,
  gstRate: 18,
  gstInclusive: true,
};

const VALID_STATUS_FILTERS: OrderStatusFilter[] = [
  'ALL_ACTIVE',
  'IN_PROCESS',
  'READY_FOR_PICKUP',
  'DELIVERED',
  'CANCELLED',
];

function pathToPortalRoute(pathname: string): PortalRoute {
  const clean = (pathname || '/').replace(/\/+$/, '') || '/';
  if (clean === '/orders') return 'orders';
  if (clean === '/pricing') return 'pricing';
  if (clean === '/reports') return 'reports';
  return 'pos';
}

function portalRouteToPath(route: PortalRoute): string {
  if (route === 'orders') return '/orders';
  if (route === 'pricing') return '/pricing';
  if (route === 'reports') return '/reports';
  return '/';
}

function searchToStatusFilter(search: string): OrderStatusFilter | null {
  if (!search) return null;
  const raw = new URLSearchParams(search).get('status')?.toUpperCase() as
    | OrderStatusFilter
    | undefined;
  return raw && VALID_STATUS_FILTERS.includes(raw) ? raw : null;
}

export function App() {
  const { dark, toggleTheme } = useTheme();
  const [pathname, setPathname] = useState<string>(() => window.location.pathname);

  const [authChecked, setAuthChecked] = useState(false);
  const [currentUser, setCurrentUser] = useState<any | null>(null);
  const [tenant, setTenant] = useState<TenantSettings>(DEFAULT_TENANT);

  const [activeRoute, setActiveRoute] = useState<PortalRoute>(() =>
    pathToPortalRoute(window.location.pathname),
  );
  const [ordersFilter, setOrdersFilter] = useState<OrderStatusFilter>(
    () => searchToStatusFilter(window.location.search) || 'ALL_ACTIVE',
  );
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<SettingsSection>('profile');

  const navigatePath = useCallback((nextPath: string) => {
    const [pathAndQuery, targetHash] = nextPath.split('#');
    const [rawPathname, rawSearch] = (pathAndQuery || '/').split('?');
    const normalizedPath = rawPathname || '/';
    const queryString = rawSearch ? `?${rawSearch}` : '';
    const fullUrl = `${normalizedPath}${queryString}${targetHash ? `#${targetHash}` : ''}`;

    const currentFull =
      window.location.pathname + window.location.search + window.location.hash;
    if (currentFull !== fullUrl) {
      window.history.pushState({}, '', fullUrl);
    }

    setPathname(normalizedPath);
    setActiveRoute(pathToPortalRoute(normalizedPath));

    const parsedFilter = searchToStatusFilter(queryString);
    if (parsedFilter) {
      setOrdersFilter(parsedFilter);
    }
  }, []);

  const navigatePortalRoute = useCallback(
    (route: PortalRoute, nextOrderFilter?: OrderStatusFilter) => {
      if (nextOrderFilter) {
        setOrdersFilter(nextOrderFilter);
      }
      setActiveRoute(route);
      const basePath = portalRouteToPath(route);
      const query =
        route === 'orders' && nextOrderFilter && nextOrderFilter !== 'ALL_ACTIVE'
          ? `?status=${nextOrderFilter}`
          : '';
      navigatePath(`${basePath}${query}`);
    },
    [navigatePath],
  );

  useEffect(() => {
    const onPopState = () => {
      const nextPathname = window.location.pathname;
      setPathname(nextPathname);
      setActiveRoute(pathToPortalRoute(nextPathname));
      const parsedFilter = searchToStatusFilter(window.location.search);
      if (parsedFilter) {
        setOrdersFilter(parsedFilter);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (pathname.startsWith('/track/')) {
      setAuthChecked(true);
      return;
    }

    let active = true;

    apiFetch('/api/v1/auth/me')
      .then(async (meRes) => {
        if (!active) return;
        if (!meRes?.user) {
          setCurrentUser(null);
          return;
        }

        setCurrentUser(meRes.user);
        const settingsRes = await apiFetch('/api/v1/store/settings').catch(() => null);
        if (!active) return;

        const mergedTenant = {
          ...(meRes?.tenant || {}),
          ...(settingsRes?.tenant || settingsRes || {}),
        };
        if (Object.keys(mergedTenant).length > 0) {
          setTenant((prev) => ({
            ...prev,
            ...mergedTenant,
            expressFee:
              mergedTenant.expressFee !== undefined
                ? Number(mergedTenant.expressFee)
                : prev.expressFee,
            gstRate:
              mergedTenant.gstRate !== undefined
                ? Number(mergedTenant.gstRate)
                : prev.gstRate,
          }));
        }

        if (window.location.pathname === '/login') {
          navigatePath('/');
        }
      })
      .catch(() => {
        if (!active) return;
        setCurrentUser(null);
      })
      .finally(() => {
        if (active) setAuthChecked(true);
      });

    return () => {
      active = false;
    };
  }, [navigatePath]);

  const handleProfileMenuAction = async (action: ProfileMenuAction) => {
    if (action === 'logout') {
      await apiFetch('/api/v1/auth/logout', { method: 'POST' }).catch(() => {});
      setCurrentUser(null);
      setTenant(DEFAULT_TENANT);
      navigatePath('/');
      return;
    }
    setSettingsSection(action);
    setSettingsModalOpen(true);
  };

  if (pathname.startsWith('/track/')) {
    return (
      <>
        <ToastContainer />
        <PublicTrackPage onNavigate={navigatePath} />
      </>
    );
  }

  // Render LoginPage immediately on /login without waiting for /api/v1/auth/me
  if (pathname === '/login' && !currentUser) {
    return (
      <>
        <ToastContainer />
        <LoginPage
          onLoginSuccess={({ user, tenant: nextTenant }) => {
            setCurrentUser(user);
            setAuthChecked(true);
            if (nextTenant) {
              setTenant((prev) => ({ ...prev, ...nextTenant }));
            }
            navigatePath('/');
          }}
        />
      </>
    );
  }

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-[#4F46E5]" />
      </div>
    );
  }

  // Render PublicSitePage for unauthenticated visitors on "/" and public pages
  if (!currentUser) {
    return (
      <>
        <ToastContainer />
        <PublicSitePage pathname={pathname} onNavigate={navigatePath} />
      </>
    );
  }

  const isSuperAdmin = String(currentUser.role || '').toUpperCase() === 'SUPER_ADMIN';
  if (isSuperAdmin && !currentUser.tenantId) {
    return (
      <>
        <ToastContainer />
        <SuperAdminPage
          user={currentUser}
          dark={dark}
          onToggleDark={toggleTheme}
          onUserUpdated={(nextU) => setCurrentUser(nextU)}
          onSwitchToStore={async (tenantId) => {
            const res = await apiFetch(`/api/v1/auth/switch-store/${tenantId}`, {
              method: 'POST',
            });
            if (res?.user) setCurrentUser(res.user);
            if (res?.tenant) setTenant((prev) => ({ ...prev, ...res.tenant }));
            navigatePortalRoute('pos');
          }}
          onLogout={() => handleProfileMenuAction('logout')}
        />
      </>
    );
  }

  const isStoreOwner = ['OWNER', 'SUPER_ADMIN'].includes(
    String(currentUser.role || '').toUpperCase(),
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      <ToastContainer />

      <StoreHeader
  activeRoute={activeRoute}
  onNavigate={(route) => navigatePortalRoute(route)}
  onProfileAction={handleProfileMenuAction}
  storeName={tenant.name}
  storeId={tenant.storeCode || tenant.id}
  staffName={currentUser.name}
  storeCode={tenant.storeCode}
  isOnline={true}
  userName={currentUser.name}
  isStoreOwner={isStoreOwner}
/>

      <main>
        {activeRoute === 'pos' && (
          <PosPage
            tenant={tenant}
            isActive={activeRoute === 'pos'}
            onOrderCreatedRedirect={() => navigatePortalRoute('orders', 'ALL_ACTIVE')}
          />
        )}

        {activeRoute === 'orders' && (
          <OrdersPage
            tenant={tenant}
            initialStatusFilter={ordersFilter}
            onNavigate={navigatePath}
          />
        )}

        {activeRoute === 'pricing' && (
          <ServicesPricingPage
            tenant={tenant}
            onTenantUpdated={(updated) => setTenant((prev) => ({ ...prev, ...updated }))}
          />
        )}

        {activeRoute === 'reports' && (
          <ReportsPage
            tenant={tenant}
            onJumpToOrders={(filter) => navigatePortalRoute('orders', filter)}
          />
        )}
      </main>

      <ProfileSettingsModal
        open={settingsModalOpen}
        initialSection={settingsSection}
        onClose={() => setSettingsModalOpen(false)}
        user={currentUser}
        tenant={tenant}
        onUpdated={(nextUser, nextTenant) => {
          if (nextUser) setCurrentUser(nextUser);
          if (nextTenant) setTenant((prev) => ({ ...prev, ...nextTenant }));
        }}
      />
    </div>
  );
}

export default App;