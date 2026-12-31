import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  StoreHeader,
  PortalRoute,
  ProfileMenuAction,
} from './components/StoreHeader';
import {
  ProfileSettingsModal,
  SettingsSection,
} from './components/ProfileSettingsModal';
import { SubscriptionModal } from './components/SubscriptionModal';
import { PosPage } from './pages/PosPage';
import { VastraDeskWordmark } from './components/VastraDeskWordmark';
import { getPlanTierVisual } from './lib/planTierTheme';
import type { OrderStatusFilter } from './pages/OrdersPage';
import { LoginPage } from './pages/LoginPage';
import { PublicSitePage } from './pages/PublicSitePage';
import { LanguageProvider } from './lib/useLanguage';
import { useVisitorAnalytics } from './lib/useVisitorAnalytics';
import { type DeviceLocationFix } from './components/LocationGate';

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
const PublicPickupDirectoryPage = lazy(() =>
  import('./pages/Pickup/PublicPickupDirectoryPage').then((m) => ({
    default: m.PublicPickupDirectoryPage,
  })),
);
const PublicStorePickupPage = lazy(() =>
  import('./pages/Pickup/PublicStorePickupPage').then((m) => ({
    default: m.PublicStorePickupPage,
  })),
);
const PickupDispatchPage = lazy(() =>
  import('./pages/Pickup/PickupDispatchPage').then((m) => ({
    default: m.PickupDispatchPage,
  })),
);
const RiderRunSheetPage = lazy(() =>
  import('./pages/Pickup/RiderRunSheetPage').then((m) => ({
    default: m.RiderRunSheetPage,
  })),
);
const RiderSingleStopPage = lazy(() =>
  import('./pages/Pickup/RiderSingleStopPage').then((m) => ({
    default: m.RiderSingleStopPage,
  })),
);
import { ToastContainer } from './components/Toast';
import { apiFetch } from './lib/apiClient';
import { useTheme } from './lib/useTheme';
import { AlertTriangle, ArrowRight, BellRing, CalendarClock, Loader2, LogOut, X } from 'lucide-react';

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
  pickupEnabled?: boolean;
  servicePincodes?: string[];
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
  waAddonRemaining?: number;
  totalQuota?: number;
  remainingQuota?: number;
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
  waAddonRemaining: 0,
};

const VALID_STATUS_FILTERS: OrderStatusFilter[] = [
  'ALL_ACTIVE',
  'IN_PROCESS',
  'READY_FOR_PICKUP',
  'DELIVERED',
  'CANCELLED',
];

const EXPIRY_REMINDER_AUTO_HIDE_MS = 60_000; // 1 minute
const SESSION_HINT_KEY = 'vastradesk_has_session';

function readSessionHint(): boolean {
  try {
    return window.sessionStorage.getItem(SESSION_HINT_KEY) === '1';
  } catch {
    return false;
  }
}

function writeSessionHint(active: boolean) {
  try {
    if (active) {
      window.sessionStorage.setItem(SESSION_HINT_KEY, '1');
    } else {
      window.sessionStorage.removeItem(SESSION_HINT_KEY);
    }
  } catch {
    // Ignore storage access issues
  }
}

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

function resolveOwnerExpiryReminder(tenantSettings: TenantSettings) {
  const accountStatus = String(tenantSettings?.subscriptionStatus || '').trim().toUpperCase();
  if (accountStatus === 'EXPIRED' || accountStatus === 'SUSPENDED') {
    return null;
  }

  const rawTier = String(tenantSettings?.planTier || '').trim().toUpperCase();
  const isTrial = rawTier === 'TRIAL' || accountStatus === 'TRIALING' || !rawTier;

  const endsAtRaw = isTrial
    ? tenantSettings?.trialEndsAt || tenantSettings?.currentPeriodEnd || null
    : tenantSettings?.currentPeriodEnd || tenantSettings?.trialEndsAt || null;

  if (!endsAtRaw) return null;

  const expiryMs = new Date(endsAtRaw).getTime();
  if (Number.isNaN(expiryMs)) return null;

  const remainingMs = expiryMs - Date.now();
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

  if (remainingMs < 0 || remainingMs > sevenDaysMs) {
    return null;
  }

  const daysLeft = Math.max(0, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));
  const planDisplayName = isTrial
    ? '30-Day Free Trial'
    : rawTier === 'STARTER'
      ? 'Starter Plan'
      : rawTier === 'GROWTH'
        ? 'Growth Plan'
        : rawTier === 'PRO'
          ? 'Pro Plan'
          : `${rawTier} Plan`;

  const expiryDateText = new Date(expiryMs).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const reminderKey = `vastradesk_plan_expiry_reminder_${tenantSettings?.id || tenantSettings?.storeCode || 'store'}_${expiryMs}`;

  return {
    daysLeft,
    isTrial,
    planDisplayName,
    expiryDateText,
    reminderKey,
  };
}

function clearExpiryReminderSessionKeys() {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.sessionStorage.length; i++) {
      const k = window.sessionStorage.key(i);
      if (k && k.startsWith('vastradesk_plan_expiry_reminder_')) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => window.sessionStorage.removeItem(k));
  } catch {
    // Ignore storage access issues
  }
}

function pathToPortalRoute(pathname: string, canAccessOwnerRoutes = true): PortalRoute {
  const clean = (pathname || '/').replace(/\/+$/, '') || '/';
  if (clean === '/orders') return 'orders';
  if (clean === '/dispatch') return 'dispatch';
  if (clean === '/pricing') return canAccessOwnerRoutes ? 'pricing' : 'pos';
  if (clean === '/reports') return canAccessOwnerRoutes ? 'reports' : 'pos';
  if (clean === '/feedback') return canAccessOwnerRoutes ? 'feedback' : 'pos';
  return 'pos';
}

function portalRouteToPath(route: PortalRoute): string {
  if (route === 'orders') return '/orders';
  if (route === 'dispatch') return '/dispatch';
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

function searchToPickupOrderId(search: string): string | null {
  if (!search) return null;
  const raw = new URLSearchParams(search).get('pickupOrderId')?.trim();
  return raw || null;
}

function RouteFallback() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
      <Loader2 className="w-6 h-6 animate-spin text-[#4F46E5]" />
    </div>
  );
}

function AppInner({ gpsFix }: { gpsFix: DeviceLocationFix | null }) {
  const { dark, toggleTheme } = useTheme();
  const [pathname, setPathname] = useState<string>(() => window.location.pathname);

  const [hasSessionHint, setHasSessionHint] = useState<boolean>(() => readSessionHint());
  const [currentUser, setCurrentUser] = useState<any | null>(null);
  const [tenant, setTenant] = useState<TenantSettings>(DEFAULT_TENANT);
  const [expiryPopupVisible, setExpiryPopupVisible] = useState(false);

  const [subscriptionModalOpen, setSubscriptionModalOpen] = useState(false);
  const [subscriptionExpiredNotice, setSubscriptionExpiredNotice] = useState(false);
  const wasOwnerLockedRef = useRef(false);

  const [pendingPickups, setPendingPickups] = useState<
    Array<{ id: string; customerName: string; pincode: string; slotWindow: string }>
  >([]);
  const [pendingPickupCount, setPendingPickupCount] = useState(0);
  const [dismissedPickupSignature, setDismissedPickupSignature] = useState<string | null>(null);

  const isPickupOrRiderPath =
    pathname === '/pickup' ||
    pathname.startsWith('/p/') ||
    pathname === '/dispatch' ||
    pathname === '/rider' ||
    pathname.startsWith('/rider/stop/');
  const analyticsTrackedPath =
    String(currentUser?.role || '').toUpperCase() === 'SUPER_ADMIN' && !currentUser?.tenantId
      ? '/super-admin'
      : pathname;
  useVisitorAnalytics(
    analyticsTrackedPath,
    currentUser?.role || 'GUEST',
    gpsFix,
    Boolean(currentUser || hasSessionHint || isPickupOrRiderPath),
  );

  const effectiveUser = currentUser || (hasSessionHint ? { name: 'Store User', role: 'OWNER' } : null);
  const isStoreOwner = isOwnerOrAdminRole(effectiveUser?.role);
  const isProFeedbackActive = useMemo(
    () => isProFeedbackSubscriptionActive(tenant),
    [tenant],
  );
  const subscriptionLocked = useMemo(
    () => (Boolean(currentUser) ? isSubscriptionExpired(tenant) : false),
    [currentUser, tenant],
  );
  const isMandatorySubscriptionLock = Boolean(
    currentUser && isStoreOwner && subscriptionLocked,
  );

  const [activeRoute, setActiveRoute] = useState<PortalRoute>(() =>
    pathToPortalRoute(window.location.pathname, true),
  );
  const [ordersFilter, setOrdersFilter] = useState<OrderStatusFilter>(
    () => searchToStatusFilter(window.location.search) || 'ALL_ACTIVE',
  );
  const [posPickupOrderId, setPosPickupOrderId] = useState<string | null>(() =>
    searchToPickupOrderId(window.location.search),
  );
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<SettingsSection>('profile');

  const navigatePath = useCallback(
    (nextPath: string, allowOwnerRoutes = isOwnerOrAdminRole(effectiveUser?.role)) => {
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
      setPosPickupOrderId(
        effectivePath === '/' ? searchToPickupOrderId(queryString) : null,
      );

      const parsedFilter = searchToStatusFilter(queryString);
      if (parsedFilter) {
        setOrdersFilter(parsedFilter);
      }
    },
    [effectiveUser?.role],
  );

  const navigatePortalRoute = useCallback(
    (route: PortalRoute, nextOrderFilter?: OrderStatusFilter) => {
      const allowOwnerRoutes = isOwnerOrAdminRole(effectiveUser?.role);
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
    [effectiveUser?.role, navigatePath],
  );

  useEffect(() => {
    if (!currentUser || !isStoreOwner) {
      wasOwnerLockedRef.current = false;
      return;
    }

    if (subscriptionLocked) {
      wasOwnerLockedRef.current = true;
      setSubscriptionExpiredNotice(true);
      setSubscriptionModalOpen(true);
      return;
    }

    if (wasOwnerLockedRef.current) {
      wasOwnerLockedRef.current = false;
      setSubscriptionExpiredNotice(false);
      setSubscriptionModalOpen(false);
      setActiveRoute('pos');
      navigatePath('/', true);
    }
  }, [currentUser, isStoreOwner, subscriptionLocked, navigatePath]);

  const isSuperAdminStandalone =
    String(currentUser?.role || '').toUpperCase() === 'SUPER_ADMIN' && !currentUser?.tenantId;
  const isDeliveryPartnerOnly = Boolean(
    currentUser?.isDeliveryPartner ||
      String(currentUser?.staffType || '').toUpperCase() === 'DELIVERY_PARTNER',
  );

  const handleOpenRider = useCallback(() => {
    navigatePath('/rider');
  }, [navigatePath]);

  const handleOpenPickupInPos = useCallback(
    (orderId: string) => {
      navigatePath(`/?pickupOrderId=${encodeURIComponent(orderId)}`);
    },
    [navigatePath],
  );

  const handleClearPickupOrderId = useCallback(() => {
    navigatePath('/');
  }, [navigatePath]);

  const handlePendingCountChange = useCallback((count: number) => {
    setPendingPickupCount((prev) => (prev === count ? prev : count));
    if (count === 0) {
      setPendingPickups((prev) => (prev.length === 0 ? prev : []));
    }
  }, []);

  useEffect(() => {
    if (!currentUser || isSuperAdminStandalone || isDeliveryPartnerOnly || subscriptionLocked) {
      setPendingPickups((prev) => (prev.length === 0 ? prev : []));
      setPendingPickupCount((prev) => (prev === 0 ? prev : 0));
      return;
    }

    if (activeRoute === 'dispatch') {
      return;
    }

    let active = true;
    let prefetchTimer: number | null = null;
    let lastPolledAt = 0;
    const pollPendingPickups = async (force = false) => {
      if (!force && document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (!force && now - lastPolledAt < 20_000) return;
      lastPolledAt = now;
      try {
        const data = await apiFetch('/api/v1/dispatch/inquiries?status=PENDING', {
          suppress401Log: true,
          bypassCache: true,
        });
        if (!active) return;
        const list = Array.isArray(data) ? data : [];
        setPendingPickups(list);
        setPendingPickupCount(list.length);
      } catch {
        // Ignore transient polling errors
      }
    };

    void pollPendingPickups(true);
    const interval = window.setInterval(() => void pollPendingPickups(false), 60_000);
    const onFocus = () => void pollPendingPickups(false);
    window.addEventListener('focus', onFocus);

    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [currentUser, isSuperAdminStandalone, isDeliveryPartnerOnly, subscriptionLocked, activeRoute]);

  const pickupAlertSignature = useMemo(
    () => pendingPickups.map((p) => p.id).join(','),
    [pendingPickups],
  );
  const showPickupAlertBanner =
    !isMandatorySubscriptionLock &&
    activeRoute !== 'dispatch' &&
    pendingPickupCount > 0 &&
    dismissedPickupSignature !== pickupAlertSignature;

  const ownerExpiryReminder = useMemo(
    () =>
      currentUser && isStoreOwner && !subscriptionLocked
        ? resolveOwnerExpiryReminder(tenant)
        : null,
    [
      currentUser,
      isStoreOwner,
      subscriptionLocked,
      tenant?.id,
      tenant?.storeCode,
      tenant?.planTier,
      tenant?.subscriptionStatus,
      tenant?.trialEndsAt,
      tenant?.currentPeriodEnd,
    ],
  );

  const expiryReminderKey = ownerExpiryReminder?.reminderKey || null;

  useEffect(() => {
    if (!expiryReminderKey) {
      setExpiryPopupVisible(false);
      return;
    }

    try {
      if (window.sessionStorage.getItem(expiryReminderKey) === 'shown') {
        return;
      }
      window.sessionStorage.setItem(expiryReminderKey, 'shown');
    } catch {
      // Ignore storage access issues
    }

    setExpiryPopupVisible(true);

    const timer = window.setTimeout(() => {
      setExpiryPopupVisible(false);
    }, EXPIRY_REMINDER_AUTO_HIDE_MS);

    return () => window.clearTimeout(timer);
  }, [expiryReminderKey]);

  const openSubscriptionModal = useCallback(
    (isExpired = false) => {
      setSubscriptionExpiredNotice(isExpired || isMandatorySubscriptionLock);
      setSubscriptionModalOpen(true);
    },
    [isMandatorySubscriptionLock],
  );

  useEffect(() => {
    const onPopState = () => {
      const allowOwnerRoutes = isOwnerOrAdminRole(effectiveUser?.role);
      const nextPathname = window.location.pathname;
      const resolvedRoute = pathToPortalRoute(nextPathname, allowOwnerRoutes);
      setPathname(nextPathname);
      setActiveRoute(resolvedRoute);
      setPosPickupOrderId(
        nextPathname === '/' ? searchToPickupOrderId(window.location.search) : null,
      );
      const parsedFilter = searchToStatusFilter(window.location.search);
      if (parsedFilter) {
        setOrdersFilter(parsedFilter);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [effectiveUser?.role]);

  useEffect(() => {
    if (!effectiveUser) return;
    const allowOwnerRoutes = isOwnerOrAdminRole(effectiveUser.role);
    if (!allowOwnerRoutes && (activeRoute === 'pricing' || activeRoute === 'reports')) {
      setActiveRoute('pos');
      setPathname('/');
      if (window.location.pathname === '/pricing' || window.location.pathname === '/reports') {
        window.history.replaceState({}, '', '/');
      }
    }
  }, [effectiveUser, activeRoute]);

  const authHydratedRef = useRef(false);
  const navigatePathRef = useRef(navigatePath);
  navigatePathRef.current = navigatePath;

  const isPublicBypassRoute =
    pathname === '/order' ||
    pathname.startsWith('/order/') ||
    pathname.startsWith('/track/') ||
    pathname === '/pickup' ||
    pathname.startsWith('/p/') ||
    pathname.startsWith('/rider/stop/') ||
    (pathname.startsWith('/feedback/') && pathname.length > '/feedback/'.length);

  useEffect(() => {
    if (isPublicBypassRoute) {
      return;
    }
    if (authHydratedRef.current) {
      return;
    }

    let active = true;
    let prefetchTimer: number | null = null;

    void apiFetch('/api/v1/auth/me', { suppress401Log: true, bypassCache: true })
      .then(async (meRes) => {
        if (!active) return;
        authHydratedRef.current = true;
        if (!meRes?.user) {
          writeSessionHint(false);
          setHasSessionHint(false);
          setCurrentUser(null);
          return;
        }

        if (meRes.user.mustChangePassword) {
          writeSessionHint(false);
          setHasSessionHint(false);
          setCurrentUser(null);
          if (window.location.pathname !== '/login') {
            navigatePathRef.current('/login', false);
          }
          return;
        }

        writeSessionHint(true);
        setHasSessionHint(true);
        setCurrentUser(meRes.user);
        const allowOwnerRoutes = isOwnerOrAdminRole(meRes.user?.role);
        setActiveRoute((prev) =>
          !allowOwnerRoutes && (prev === 'pricing' || prev === 'reports') ? 'pos' : prev,
        );

        const settingsRes = await apiFetch('/api/v1/store/settings', {
          suppress401Log: true,
        }).catch(() => null);
        if (!active) return;

        const mergedTenant = {
          ...(meRes?.tenant || {}),
          ...(settingsRes?.tenant || settingsRes || {}),
        };
        if (Object.keys(mergedTenant).length > 0) {
          setTenant((prev) => ({
            ...prev,
            ...mergedTenant,
            waAddonRemaining:
              mergedTenant.waAddonRemaining !== undefined
                ? Number(mergedTenant.waAddonRemaining)
                : prev.waAddonRemaining ?? 0,
            waUsedCurrent:
              mergedTenant.waUsedCurrent !== undefined
                ? Number(mergedTenant.waUsedCurrent)
                : prev.waUsedCurrent ?? 0,
            waQuotaMonthly:
              mergedTenant.waQuotaMonthly !== undefined
                ? Number(mergedTenant.waQuotaMonthly)
                : prev.waQuotaMonthly,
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
          navigatePathRef.current('/', allowOwnerRoutes);
        }
        prefetchTimer = window.setTimeout(() => {
          prefetchTimer = null;
          void import('./pages/OrdersPage');
          void import('./pages/Pickup/PickupDispatchPage');
          if (allowOwnerRoutes) {
            void import('./pages/ServicesPricingPage');
            void import('./pages/ReportsPage');
          }
        }, 800);
      })
      .catch(() => {
        if (!active) return;
        authHydratedRef.current = true;
        writeSessionHint(false);
        setHasSessionHint(false);
        setCurrentUser(null);
      });

    return () => {
      active = false;
      if (prefetchTimer !== null) {
        window.clearTimeout(prefetchTimer);
      }
    };
  }, [isPublicBypassRoute]);

  const handleProfileMenuAction = async (action: ProfileMenuAction) => {
    if (action === 'logout') {
      await apiFetch('/api/v1/auth/logout', { method: 'POST' }).catch(() => {});
      authHydratedRef.current = false;
      writeSessionHint(false);
      setHasSessionHint(false);
      clearExpiryReminderSessionKeys();
      wasOwnerLockedRef.current = false;
      setExpiryPopupVisible(false);
      setSubscriptionModalOpen(false);
      setCurrentUser(null);
      setTenant(DEFAULT_TENANT);
      navigatePath('/', true);
      return;
    }
    if (action === 'billing') {
      openSubscriptionModal(false);
      return;
    }
    setSettingsSection(action);
    setSettingsModalOpen(true);
  };

  if (pathname === '/pickup') {
    return (
      <>
        <ToastContainer />
        <Suspense fallback={<RouteFallback />}>
          <PublicPickupDirectoryPage
            onSelectStore={(storeCode) => navigatePath(`/p/${encodeURIComponent(storeCode)}`)}
            onNavigate={navigatePath}
          />
        </Suspense>
      </>
    );
  }
  if (pathname.startsWith('/p/') && pathname.length > '/p/'.length) {
    const storeCodeParam = pathname.slice('/p/'.length).split('/')[0];
    return (
      <>
        <ToastContainer />
        <Suspense fallback={<RouteFallback />}>
          <PublicStorePickupPage storeCode={storeCodeParam} onNavigate={navigatePath} />
        </Suspense>
      </>
    );
  }
  if (pathname === '/order' || pathname.startsWith('/order/')) {
    const storeCodeParam = pathname.startsWith('/order/')
      ? pathname.slice('/order/'.length).split('/')[0]
      : undefined;
    return (
      <>
        <ToastContainer />
        <Suspense fallback={<RouteFallback />}>
          <PublicCustomerOrderPage initialStoreCode={storeCodeParam} onNavigate={navigatePath} />
        </Suspense>
      </>
    );
  }
  if (pathname.startsWith('/rider/stop/') && pathname.length > '/rider/stop/'.length) {
    const stopToken = pathname.slice('/rider/stop/'.length).split('/')[0];
    return (
      <>
        <ToastContainer />
        <Suspense fallback={<RouteFallback />}>
          <RiderSingleStopPage token={decodeURIComponent(stopToken)} />
        </Suspense>
      </>
    );
  }
  if (pathname.startsWith('/track/')) {
    return (
      <>
        <ToastContainer />
        <Suspense fallback={<RouteFallback />}>
          <PublicTrackPage onNavigate={navigatePath} />
        </Suspense>
      </>
    );
  }
  if (pathname.startsWith('/feedback/') && pathname.length > '/feedback/'.length) {
    return (
      <>
        <ToastContainer />
        <Suspense fallback={<RouteFallback />}>
          <PublicFeedbackPage onNavigate={navigatePath} />
        </Suspense>
      </>
    );
  }

  if ((pathname === '/login' || pathname === '/rider') && !effectiveUser) {
    const returnToRider = pathname === '/rider';
    return (
      <>
        <ToastContainer />
        <LoginPage
          onLoginSuccess={({ user, tenant: nextTenant }) => {
            if (user?.mustChangePassword) {
              return;
            }
            writeSessionHint(true);
            setHasSessionHint(true);
            clearExpiryReminderSessionKeys();
            setCurrentUser(user);
            if (nextTenant) {
              setTenant((prev) => ({ ...prev, ...nextTenant }));
            }
            const isDp = Boolean(
              user?.isDeliveryPartner ||
                String(user?.staffType || '').toUpperCase() === 'DELIVERY_PARTNER',
            );
            navigatePath(
              isDp || returnToRider ? '/rider' : '/',
              isOwnerOrAdminRole(user?.role),
            );
          }}
        />
      </>
    );
  }

  if (!effectiveUser) {
    return (
      <>
        <ToastContainer />
        <PublicSitePage pathname={pathname} onNavigate={navigatePath} />
      </>
    );
  }

  if (currentUser?.mustChangePassword) {
    return (
      <>
        <ToastContainer />
        <LoginPage
          onLoginSuccess={({ user, tenant: nextTenant }) => {
            if (user?.mustChangePassword) return;
            writeSessionHint(true);
            setHasSessionHint(true);
            clearExpiryReminderSessionKeys();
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

  const isSuperAdmin = String(currentUser?.role || '').toUpperCase() === 'SUPER_ADMIN';
  if (isSuperAdmin && !currentUser?.tenantId) {
    return (
      <>
        <ToastContainer />
        <Suspense fallback={<RouteFallback />}>
          <SuperAdminPage
            user={currentUser}
            dark={dark}
            onToggleDark={toggleTheme}
            onUserUpdated={(nextU) => setCurrentUser(nextU)}
            onSwitchToStore={async (tenantId) => {
              const res = await apiFetch(`/api/v1/auth/switch-store/${tenantId}`, {
                method: 'POST',
              });
              writeSessionHint(true);
              setHasSessionHint(true);
              clearExpiryReminderSessionKeys();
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

  if (isDeliveryPartnerOnly) {
    return (
      <>
        <ToastContainer />
        <Suspense fallback={<RouteFallback />}>
          <RiderRunSheetPage
            isDeliveryPartnerOnly
            userName={currentUser?.name}
            storeName={tenant.name}
            onLogout={() => void handleProfileMenuAction('logout')}
          />
        </Suspense>
      </>
    );
  }

  if (pathname === '/rider') {
    return (
      <>
        <ToastContainer />
        <Suspense fallback={<RouteFallback />}>
          <RiderRunSheetPage />
        </Suspense>
      </>
    );
  }

  if (subscriptionLocked && !isStoreOwner) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col">
        <ToastContainer />
        <header className="w-full bg-white border-b border-slate-200/80 px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <img
              src="/favicon.svg"
              alt="VastraDesk"
              className="w-8 h-8 sm:w-9 sm:h-9 object-contain shrink-0 select-none"
            />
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
          </div>
        </main>
      </div>
    );
  }

  const isUrgentExpiry = ownerExpiryReminder ? ownerExpiryReminder.daysLeft <= 1 : false;
  const expiryTimingSummary = ownerExpiryReminder
    ? ownerExpiryReminder.daysLeft === 0
      ? 'ends today'
      : ownerExpiryReminder.daysLeft === 1
        ? 'ends tomorrow'
        : `ends in ${ownerExpiryReminder.daysLeft} days`
    : '';

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      <ToastContainer />

      <StoreHeader
        activeRoute={activeRoute}
        onNavigate={(route) => {
          if (!isMandatorySubscriptionLock) navigatePortalRoute(route);
        }}
        onProfileAction={handleProfileMenuAction}
        storeName={tenant.name}
        storeId={tenant.storeCode || tenant.id}
        staffName={currentUser?.name || effectiveUser.name}
        storeCode={tenant.storeCode}
        planTier={tenant.planTier}
        isOnline={true}
        userName={currentUser?.name || effectiveUser.name}
        isStoreOwner={isStoreOwner}
        canAccessFeedback={isProFeedbackActive}
        pendingPickupCount={pendingPickupCount}
      />

      {showPickupAlertBanner && (
        <div
          role="status"
          aria-live="polite"
          className="w-full bg-amber-50 border-b border-amber-200/90 px-3 sm:px-6 py-2.5"
        >
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-7 h-7 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                <BellRing className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-amber-950 truncate">
                  {pendingPickupCount === 1
                    ? '1 new doorstep pickup request awaiting approval'
                    : `${pendingPickupCount} new doorstep pickup requests awaiting approval`}
                </p>
                {pendingPickups[0] && (
                  <p className="text-[11px] text-amber-800 truncate">
                    Latest: {pendingPickups[0].customerName} ({pendingPickups[0].pincode}) ·{' '}
                    {pendingPickups[0].slotWindow}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => navigatePortalRoute('dispatch')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-semibold transition"
              >
                <span>Review &amp; Approve</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Dismiss pickup alert"
                onClick={() => setDismissedPickupSignature(pickupAlertSignature)}
                className="p-1.5 rounded-lg text-amber-700 hover:bg-amber-100 transition"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {!isMandatorySubscriptionLock && expiryPopupVisible && ownerExpiryReminder && (
        <div
          aria-live="polite"
          className="fixed bottom-20 lg:bottom-5 right-4 sm:right-6 z-40 max-w-sm w-[calc(100vw-2rem)] sm:w-[376px] pointer-events-none"
        >
          <div className="pointer-events-auto rounded-2xl bg-white border border-slate-200/90 shadow-lg overflow-hidden">
            <div
              className={`h-1 w-full ${
                isUrgentExpiry ? 'bg-rose-600' : 'bg-amber-600'
              }`}
            />

            <div className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${
                      isUrgentExpiry
                        ? 'bg-rose-50 border-rose-200/80 text-rose-700'
                        : 'bg-amber-50 border-amber-200/80 text-amber-700'
                    }`}
                  >
                    <CalendarClock className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-slate-900 truncate">
                        Subscription Renewal
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0 ${
                          isUrgentExpiry
                            ? 'bg-rose-50 text-rose-700 border border-rose-200/70'
                            : 'bg-amber-50 text-amber-800 border border-amber-200/70'
                        }`}
                      >
                        {ownerExpiryReminder.daysLeft === 0
                          ? 'Due Today'
                          : ownerExpiryReminder.daysLeft === 1
                            ? '1d left'
                            : `${ownerExpiryReminder.daysLeft}d left`}
                      </span>
                    </div>
                    <p className="text-[11px] font-medium text-slate-500 truncate">
                      {ownerExpiryReminder.planDisplayName} · Valid through{' '}
                      {ownerExpiryReminder.expiryDateText}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setExpiryPopupVisible(false)}
                  aria-label="Dismiss renewal notice"
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="mt-2.5 text-xs text-slate-600 leading-relaxed">
                Your{' '}
                <strong className="font-semibold text-slate-900">
                  {ownerExpiryReminder.planDisplayName}
                </strong>{' '}
                {expiryTimingSummary}.{' '}
                {ownerExpiryReminder.isTrial
                  ? 'Select a paid plan to keep billing, racks, and customer updates uninterrupted.'
                  : 'Complete renewal ahead of time to keep shop billing uninterrupted.'}
              </p>

              <div className="mt-3.5 pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setExpiryPopupVisible(false);
                    openSubscriptionModal(false);
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-semibold transition"
                >
                  {ownerExpiryReminder.isTrial ? 'Choose Plan' : 'Renew Plan'}
                </button>

                <span className="text-[11px] text-slate-400 tabular-nums">
                  Auto-closes in 60s
                </span>
              </div>
            </div>

            <div className="h-0.5 w-full bg-slate-100">
              <div
                style={{ animationDuration: `${EXPIRY_REMINDER_AUTO_HIDE_MS}ms` }}
                className={`h-full origin-left animate-[appExpiryBarShrink_linear_forwards] ${
                  isUrgentExpiry ? 'bg-rose-500/80' : 'bg-amber-500/80'
                }`}
              />
            </div>
          </div>

          <style>{`
            @keyframes appExpiryBarShrink {
              from { transform: scaleX(1); }
              to { transform: scaleX(0); }
            }
          `}</style>
        </div>
      )}

      <main className={`pb-20 lg:pb-0 ${isMandatorySubscriptionLock ? 'pointer-events-none select-none' : ''}`}>
        <Suspense fallback={<RouteFallback />}>
          {activeRoute === 'dispatch' && (
            <PickupDispatchPage
              storeCode={tenant.storeCode}
              onOpenRider={handleOpenRider}
              onOpenPickupInPos={handleOpenPickupInPos}
              onPendingCountChange={handlePendingCountChange}
            />
          )}

          {activeRoute === 'pos' && (
            <PosPage
              tenant={tenant}
              isActive={activeRoute === 'pos'}
              pickupOrderId={posPickupOrderId}
              onClearPickupOrderId={handleClearPickupOrderId}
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

      {!isMandatorySubscriptionLock && (
        <ProfileSettingsModal
          open={settingsModalOpen}
          initialSection={settingsSection}
          onClose={() => setSettingsModalOpen(false)}
          user={currentUser || effectiveUser}
          tenant={tenant}
          onOpenSubscription={() => openSubscriptionModal(false)}
          onUpdated={(nextUser, nextTenant) => {
            if (nextUser) setCurrentUser(nextUser);
            if (nextTenant) setTenant((prev) => ({ ...prev, ...nextTenant }));
          }}
        />
      )}

      <SubscriptionModal
        open={subscriptionModalOpen || isMandatorySubscriptionLock}
        onClose={() => {
          if (!isMandatorySubscriptionLock) {
            setSubscriptionModalOpen(false);
          }
        }}
        onLogout={() => handleProfileMenuAction('logout')}
        user={currentUser || effectiveUser}
        tenant={tenant}
        expiredNotice={subscriptionExpiredNotice || isMandatorySubscriptionLock}
        mandatory={isMandatorySubscriptionLock}
        onSubscriptionUpdated={(nextTenant) => {
          setTenant((prev) => ({ ...prev, ...nextTenant }));
        }}
      />
    </div>
  );
}

export function App() {
  return (
    <LanguageProvider>
      <AppInner gpsFix={null} />
    </LanguageProvider>
  );
}

export default App;