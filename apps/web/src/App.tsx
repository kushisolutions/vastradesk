import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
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
import { VastraDeskWordmark } from './components/VastraDeskWordmark';
import { getPlanTierVisual } from './lib/planTierTheme';
import type { OrderStatusFilter } from './pages/OrdersPage';
import { LoginPage } from './pages/LoginPage';
import { PublicSitePage } from './pages/PublicSitePage';
import { LanguageProvider } from './lib/useLanguage';
import { useVisitorAnalytics } from './lib/useVisitorAnalytics';
import { LocationGate, type DeviceLocationFix } from './components/LocationGate';

const OrdersPage = lazy(() =>
  import('./pages/OrdersPage').then((m) => ({ default: m.OrdersPage })),
);
const ServicesPricingPage = lazy(() =>
  import('./pages/ServicesPricingPage').then((m) => ({ default: m.ServicesPricingPage })),
);
const ReportsPage = lazy(() =>
  import('./pages/ReportsPage').then((m) => ({ default: m.ReportsPage })),
);
const PublicTrackPage = lazy(() =>
  import('./pages/PublicTrackPage').then((m) => ({ default: m.PublicTrackPage })),
);
const PublicFeedbackPage = lazy(() =>
  import('./pages/PublicFeedbackPage').then((m) => ({ default: m.PublicFeedbackPage })),
);
const CustomerFeedbackPage = lazy(() =>
  import('./pages/CustomerFeedbackPage').then((m) => ({ default: m.CustomerFeedbackPage })),
);
const PublicCustomerOrderPage = lazy(() =>
  import('./pages/PublicCustomerOrderPage').then((m) => ({ default: m.PublicCustomerOrderPage })),
);
const SuperAdminPage = lazy(() =>
  import('./pages/SuperAdminPage').then((m) => ({ default: m.SuperAdminPage })),
);
import { ToastContainer } from './components/Toast';
import { apiFetch } from './lib/apiClient';
import { useTheme } from './lib/useTheme';
import { AlertTriangle, CreditCard, Loader2, LogOut } from 'lucide-react';

export type PlanTier = 'TRIAL' | 'STARTER' | 'GROWTH' | 'PRO';
export type SubscriptionStatus = 'TRIALING' | 'ACTIVE' | 'PAST_DUE' | 'EXPIRED' | 'SUSPENDED';

interface TenantSettings {
  id?: string;
  name?: string;
  storeCode?: string;
  staffName?: string;
  upiId?: string;
  address?: string;
  phone?: string;
  expressFee?: number;
  dailyDeliverySlotLimit?: number;
  dailyExpressSlotLimit?: number;
  gstEnabled?: boolean;
  gstin?: string;
  gstRate?: number;
  gstInclusive?: boolean;
  planTier?: PlanTier | string;
  subscriptionStatus?: SubscriptionStatus | string;
  billingCycle?: 'MONTHLY' | 'ANNUAL' | string;
  trialEndsAt?: string | null;
  currentPeriodStart?: string | null;
  currentPeriodEnd?: string | null;
  maxStaffCount?: number;
  waQuotaMonthly?: number;
  waUsedCurrent?: number;
  isFeedbackEnabled?: boolean;
}

const DEFAULT_TENANT: TenantSettings = {
  name: 'VastraDesk Store',
  storeCode: '',
  expressFee: 0,
  dailyDeliverySlotLimit: 0,
  dailyExpressSlotLimit: 0,
  gstEnabled: false,
  gstRate: 18,
  gstInclusive: true,
  planTier: 'TRIAL',
  subscriptionStatus: 'TRIALING',
};

const VALID_STATUS_FILTERS: OrderStatusFilter[] = [
  'ALL_ACTIVE',
  'IN_PROCESS',
  'READY_FOR_PICKUP',
  'DELIVERED',
  'CANCELLED',
];

function isOwnerOrAdminRole(role: unknown): boolean {
  return ['OWNER', 'SUPER_ADMIN'].includes(String(role || '').toUpperCase());
}

function isSubscriptionExpired(tenantSettings: TenantSettings): boolean {
  const status = String(tenantSettings.subscriptionStatus || '').toUpperCase();
  if (status === 'EXPIRED' || status === 'SUSPENDED') return true;

  const now = Date.now();
  const tier = String(tenantSettings.planTier || '').toUpperCase();

  if ((tier === 'TRIAL' || status === 'TRIALING') && tenantSettings.trialEndsAt) {
    const trialEndMs = new Date(tenantSettings.trialEndsAt).getTime();
    if (!Number.isNaN(trialEndMs) && now > trialEndMs) {
      return true;
    }
  }

  if (status === 'ACTIVE' && tenantSettings.currentPeriodEnd) {
    const periodEndMs = new Date(tenantSettings.currentPeriodEnd).getTime();
    if (!Number.isNaN(periodEndMs) && now > periodEndMs) {
      return true;
    }
  }

  return false;
}

function isProFeedbackSubscriptionActive(tenantSettings: TenantSettings): boolean {
  const tier = String(tenantSettings.planTier || '').toUpperCase();
  const subStatus = String(tenantSettings.subscriptionStatus || '').toUpperCase();
  if (tier !== 'PRO' || subStatus !== 'ACTIVE') return false;
  if (tenantSettings.currentPeriodEnd) {
    const periodEndMs = new Date(tenantSettings.currentPeriodEnd).getTime();
    if (!Number.isNaN(periodEndMs) && Date.now() > periodEndMs) {
      return false;
    }
  }
  return true;
}

function pathToPortalRoute(pathname: string, canAccessOwnerRoutes = true): PortalRoute {
  const clean = (pathname || '/').replace(/\/+$/, '') || '/';
  if (clean === '/orders') return 'orders';
  if (clean === '/pricing') return canAccessOwnerRoutes ? 'pricing' : 'pos';
  if (clean === '/reports') return canAccessOwnerRoutes ? 'reports' : 'pos';
  if (clean === '/feedback') return canAccessOwnerRoutes ? 'feedback' : 'pos';
  return 'pos';
}

function portalRouteToPath(route: PortalRoute): string {
  if (route === 'orders') return '/orders';
  if (route === 'pricing') return '/pricing';
  if (route === 'reports') return '/reports';
  if (route === 'feedback') return '/feedback';
  return '/';
}

function searchToStatusFilter(search: string): OrderStatusFilter | null {
  if (!search) return null;
  const raw = new URLSearchParams(search).get('status')?.toUpperCase() as
    | OrderStatusFilter
    | undefined;
  return raw && VALID_STATUS_FILTERS.includes(raw) ? raw : null;
}

function AppInner({ gpsFix }: { gpsFix: DeviceLocationFix | null }) {
  const { dark, toggleTheme } = useTheme();
  const [pathname, setPathname] = useState<string>(() => window.location.pathname);

  const [authChecked, setAuthChecked] = useState(false);
  const [currentUser, setCurrentUser] = useState<any | null>(null);
  const [tenant, setTenant] = useState<TenantSettings>(DEFAULT_TENANT);

  const analyticsTrackedPath =
    String(currentUser?.role || '').toUpperCase() === 'SUPER_ADMIN' && !currentUser?.tenantId
      ? '/super-admin'
      : pathname;
  useVisitorAnalytics(analyticsTrackedPath, currentUser?.role || 'GUEST', gpsFix);

  const isStoreOwner = isOwnerOrAdminRole(currentUser?.role);
  const isProFeedbackActive = useMemo(
    () => isProFeedbackSubscriptionActive(tenant),
    [tenant],
  );
  const subscriptionLocked = useMemo(
    () => (Boolean(currentUser) ? isSubscriptionExpired(tenant) : false),
    [currentUser, tenant],
  );

  const [activeRoute, setActiveRoute] = useState<PortalRoute>(() =>
    pathToPortalRoute(window.location.pathname, true),
  );
  const [ordersFilter, setOrdersFilter] = useState<OrderStatusFilter>(
    () => searchToStatusFilter(window.location.search) || 'ALL_ACTIVE',
  );
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<SettingsSection>('profile');

  const navigatePath = useCallback(
    (nextPath: string, allowOwnerRoutes = isOwnerOrAdminRole(currentUser?.role)) => {
      const [pathAndQuery, targetHash] = nextPath.split('#');
      const [rawPathname, rawSearch] = (pathAndQuery || '/').split('?');
      const normalizedPath = rawPathname || '/';
      const resolvedRoute = pathToPortalRoute(normalizedPath, allowOwnerRoutes);
      const effectivePath =
        (normalizedPath === '/pricing' ||
          normalizedPath === '/reports' ||
          normalizedPath === '/feedback') &&
        !allowOwnerRoutes
          ? portalRouteToPath(resolvedRoute)
          : normalizedPath;
      const queryString = rawSearch ? `?${rawSearch}` : '';
      const fullUrl = `${effectivePath}${queryString}${targetHash ? `#${targetHash}` : ''}`;

      const currentFull =
        window.location.pathname + window.location.search + window.location.hash;
      if (currentFull !== fullUrl) {
        window.history.pushState({}, '', fullUrl);
      }

      setPathname(effectivePath);
      setActiveRoute(resolvedRoute);

      const parsedFilter = searchToStatusFilter(queryString);
      if (parsedFilter) {
        setOrdersFilter(parsedFilter);
      }
    },
    [currentUser?.role],
  );

  const navigatePortalRoute = useCallback(
    (route: PortalRoute, nextOrderFilter?: OrderStatusFilter) => {
      const allowOwnerRoutes = isOwnerOrAdminRole(currentUser?.role);
      const safeRoute: PortalRoute =
        (route === 'pricing' || route === 'reports') && !allowOwnerRoutes ? 'pos' : route;

      if (nextOrderFilter) {
        setOrdersFilter(nextOrderFilter);
      }
      setActiveRoute(safeRoute);
      const basePath = portalRouteToPath(safeRoute);
      const query =
        safeRoute === 'orders' && nextOrderFilter && nextOrderFilter !== 'ALL_ACTIVE'
          ? `?status=${nextOrderFilter}`
          : '';
      navigatePath(`${basePath}${query}`, allowOwnerRoutes);
    },
    [currentUser?.role, navigatePath],
  );

  useEffect(() => {
    const onPopState = () => {
      const allowOwnerRoutes = isOwnerOrAdminRole(currentUser?.role);
      const nextPathname = window.location.pathname;
      const resolvedRoute = pathToPortalRoute(nextPathname, allowOwnerRoutes);
      setPathname(nextPathname);
      setActiveRoute(resolvedRoute);
      const parsedFilter = searchToStatusFilter(window.location.search);
      if (parsedFilter) {
        setOrdersFilter(parsedFilter);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [currentUser?.role]);

  useEffect(() => {
    if (!currentUser) return;
    const allowOwnerRoutes = isOwnerOrAdminRole(currentUser.role);
    if (!allowOwnerRoutes && (activeRoute === 'pricing' || activeRoute === 'reports')) {
      setActiveRoute('pos');
      setPathname('/');
      if (window.location.pathname === '/pricing' || window.location.pathname === '/reports') {
        window.history.replaceState({}, '', '/');
      }
    }
  }, [currentUser, activeRoute]);

  useEffect(() => {
    if (pathname === '/order' || pathname.startsWith('/order/') || pathname.startsWith('/track/')) {
      setAuthChecked(true);
      return;
    }

    let active = true;

    const settingsPromise = apiFetch('/api/v1/store/settings', { suppress401Log: true }).catch(() => null);
    apiFetch('/api/v1/auth/me')
      .then(async (meRes) => {
        if (!active) return;
        if (!meRes?.user) {
          setCurrentUser(null);
          return;
        }

        // If account still requires forced password reset + 8-char WhatsApp code, do not open store portal
        if (meRes.user.mustChangePassword) {
          setCurrentUser(null);
          if (window.location.pathname !== '/login') {
            navigatePath('/login', false);
          }
          return;
        }

        setCurrentUser(meRes.user);
        const allowOwnerRoutes = isOwnerOrAdminRole(meRes.user?.role);
        setActiveRoute((prev) =>
          !allowOwnerRoutes && (prev === 'pricing' || prev === 'reports') ? 'pos' : prev,
        );

        const settingsRes = await settingsPromise;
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
            dailyDeliverySlotLimit:
              mergedTenant.dailyDeliverySlotLimit !== undefined
                ? Number(mergedTenant.dailyDeliverySlotLimit)
                : prev.dailyDeliverySlotLimit,
            dailyExpressSlotLimit:
              mergedTenant.dailyExpressSlotLimit !== undefined
                ? Number(mergedTenant.dailyExpressSlotLimit)
                : prev.dailyExpressSlotLimit,
            gstRate:
              mergedTenant.gstRate !== undefined
                ? Number(mergedTenant.gstRate)
                : prev.gstRate,
          }));
        }

        if (window.location.pathname === '/login') {
          navigatePath('/', allowOwnerRoutes);
        }
        setTimeout(() => {
          void import('./pages/OrdersPage');
          if (allowOwnerRoutes) {
            void import('./pages/ServicesPricingPage');
            void import('./pages/ReportsPage');
          }
        }, 800);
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
  }, [navigatePath, pathname]);

  const handleProfileMenuAction = async (action: ProfileMenuAction) => {
    if (action === 'logout') {
      await apiFetch('/api/v1/auth/logout', { method: 'POST' }).catch(() => {});
      setCurrentUser(null);
      setTenant(DEFAULT_TENANT);
      navigatePath('/', true);
      return;
    }
    setSettingsSection(action);
    setSettingsModalOpen(true);
  };

  if (pathname === '/order' || pathname.startsWith('/order/')) {
    const storeCodeParam = pathname.startsWith('/order/')
      ? pathname.slice('/order/'.length).split('/')[0]
      : undefined;
    return (
      <>
        <ToastContainer />
        <Suspense
          fallback={
            <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-[#4F46E5]" />
            </div>
          }
        >
          <PublicCustomerOrderPage initialStoreCode={storeCodeParam} onNavigate={navigatePath} />
        </Suspense>
      </>
    );
  }
  if (pathname.startsWith('/track/')) {
    return (
      <>
        <ToastContainer />
        <Suspense
          fallback={
            <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-[#4F46E5]" />
            </div>
          }
        >
          <PublicTrackPage onNavigate={navigatePath} />
        </Suspense>
      </>
    );
  }
  if (pathname.startsWith('/feedback/') && pathname.length > '/feedback/'.length) {
    return (
      <>
        <ToastContainer />
        <Suspense
          fallback={
            <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-[#4F46E5]" />
            </div>
          }
        >
          <PublicFeedbackPage onNavigate={navigatePath} />
        </Suspense>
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
            if (user?.mustChangePassword) {
              return;
            }
            setCurrentUser(user);
            setAuthChecked(true);
            if (nextTenant) {
              setTenant((prev) => ({ ...prev, ...nextTenant }));
            }
            navigatePath('/', isOwnerOrAdminRole(user?.role));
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

  // Guard: If an unactivated user state ever reaches AppInner, force LoginPage
  if (currentUser.mustChangePassword) {
    return (
      <>
        <ToastContainer />
        <LoginPage
          onLoginSuccess={({ user, tenant: nextTenant }) => {
            if (user?.mustChangePassword) return;
            setCurrentUser(user);
            if (nextTenant) {
              setTenant((prev) => ({ ...prev, ...nextTenant }));
            }
            navigatePath('/', isOwnerOrAdminRole(user?.role));
          }}
        />
      </>
    );
  }

  const isSuperAdmin = String(currentUser.role || '').toUpperCase() === 'SUPER_ADMIN';
  if (isSuperAdmin && !currentUser.tenantId) {
    return (
      <>
        <ToastContainer />
        <Suspense
          fallback={
            <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-[#4F46E5]" />
            </div>
          }
        >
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
        </Suspense>
      </>
    );
  }

  if (subscriptionLocked && !isSuperAdmin) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col">
        <ToastContainer />
        <header className="w-full bg-white border-b border-slate-200/80 px-4 sm:px-6 h-16 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[15px] font-extrabold text-slate-900">
                {(tenant.name || tenant.storeCode || 'VastraDesk Store').trim()}
              </span>
              {(tenant.storeCode || tenant.id) && (
                <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200/80 text-slate-700 text-[10px] font-bold">
                  {(tenant.storeCode || tenant.id || '').trim()}
                </span>
              )}
              {getPlanTierVisual(tenant.planTier).emoji && (
                <span
                  title={getPlanTierVisual(tenant.planTier).title}
                  className="text-lg sm:text-xl leading-none shrink-0 select-none"
                >
                  {getPlanTierVisual(tenant.planTier).emoji}
                </span>
              )}
            </div>
            <span className="text-[11px] text-slate-500 font-medium">powered by <VastraDeskWordmark /></span>
          </div>

          <button
            type="button"
            onClick={() => handleProfileMenuAction('logout')}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </header>

        <main className="flex-1 flex items-center justify-center p-4">
          <div className="max-w-lg w-full bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
            <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5" />
            </div>

            {isStoreOwner ? (
              <>
                <h1 className="text-lg font-extrabold text-slate-900">
                  Trial / Subscription Expired
                </h1>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Your 30-day trial or active subscription period for{' '}
                  <span className="font-semibold text-slate-900">
                    {tenant.name || 'your store'}
                  </span>{' '}
                  has ended. Choose a VastraDesk plan to continue counter billing, rack tracking,
                  and customer notifications.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 text-xs">
                  {[
                    { tier: 'STARTER' as const, name: 'Starter', price: '₹999/mo', sub: '800 WA · 1 Staff' },
                    { tier: 'GROWTH' as const, name: 'Growth', price: '₹1,499/mo', sub: '2,500 WA · Photo Proof' },
                    { tier: 'PRO' as const, name: 'Pro', price: '₹2,499/mo', sub: '6,000 WA · Multi-Staff' },
                  ].map((item) => {
                    const tv = getPlanTierVisual(item.tier);
                    return (
                      <div key={item.tier} className={`rounded-xl border p-3 ${tv.cardClass}`}>
                        <p className="font-bold text-slate-900 flex items-center gap-1.5">
                          <span>{tv.emoji}</span>
                          <span>{item.name}</span>
                        </p>
                        <p className={`text-base font-extrabold mt-0.5 ${tv.priceClass}`}>{item.price}</p>
                        <p className="text-slate-600 mt-1">{item.sub}</p>
                      </div>
                    );
                  })}
                </div>
                <div className="pt-2 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => navigatePortalRoute('pos')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-bold transition"
                  >
                    <CreditCard className="w-4 h-4" />
                    <span>Subscribe to a Plan</span>
                  </button>
                </div>
              </>
            ) : (
              <>
                <h1 className="text-lg font-extrabold text-slate-900">
                  Store Subscription Inactive
                </h1>
                <p className="text-sm text-slate-600 leading-relaxed">
                  The trial or subscription period for{' '}
                  <span className="font-semibold text-slate-900">
                    {tenant.name || 'this store'}
                  </span>{' '}
                  has ended. Please contact your Store Owner to subscribe to a VastraDesk plan so
                  counter operations can continue.
                </p>
              </>
            )}
          </div>
        </main>
      </div>
    );
  }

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
        planTier={tenant.planTier}
        isOnline={true}
        userName={currentUser.name}
        isStoreOwner={isStoreOwner}
        canAccessFeedback={isProFeedbackActive}
      />

      <main className="pb-20 lg:pb-0">
        <Suspense
          fallback={
            <div className="min-h-[40vh] flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-[#4F46E5]" />
            </div>
          }
        >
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

          {activeRoute === 'pricing' && isStoreOwner && (
            <ServicesPricingPage
              tenant={tenant}
              onTenantUpdated={(updated) => setTenant((prev) => ({ ...prev, ...updated }))}
            />
          )}

          {activeRoute === 'reports' && isStoreOwner && (
            <ReportsPage
              tenant={tenant}
              onJumpToOrders={(filter) => navigatePortalRoute('orders', filter)}
            />
          )}

          {activeRoute === 'feedback' && isStoreOwner && (
            <CustomerFeedbackPage
              tenant={tenant}
              isProActive={isProFeedbackActive}
              onOpenBilling={() => {
                setSettingsSection('billing');
                setSettingsModalOpen(true);
              }}
              onNavigate={navigatePath}
            />
          )}
        </Suspense>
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

export function App() {
  const [gpsFix, setGpsFix] = useState<DeviceLocationFix | null>(null);

  return (
    <LanguageProvider>
      <LocationGate onLocationGranted={setGpsFix}>
        <AppInner gpsFix={gpsFix} />
      </LocationGate>
    </LanguageProvider>
  );
}

export default App;