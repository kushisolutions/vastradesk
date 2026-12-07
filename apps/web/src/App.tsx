import React, { useState, useEffect, useCallback } from 'react';
import {
  ShoppingBag,
  ClipboardList,
  Tag,
  ShieldCheck,
  BarChart3,
  LogOut,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { apiFetch, getStoredToken, setStoredToken } from './lib/apiClient';
import { queueOfflineOrder, flushOfflineOrders } from './lib/offlineQueue';
import { useTheme } from './lib/useTheme';
import { VastraDeskLogo, ThemeToggle } from './components/VisualIcons';
import { LoginPage } from './pages/LoginPage';
import { PosPage } from './pages/PosPage';
import { OrdersPage } from './pages/OrdersPage';
import { CatalogPage } from './pages/CatalogPage';
import { OwnerDashboardPage } from './pages/OwnerDashboardPage';
import { AdminPage } from './pages/AdminPage';
import { PublicTrackPage } from './pages/PublicTrackPage';
import {
  AuthUser,
  Order,
  ServiceItem,
  TenantSummary,
  StaffMember,
  StoreReport,
  ReportRange,
  CreatedStoreCredentials,
} from './types';

type Tab = 'pos' | 'orders' | 'catalog' | 'owner' | 'admin';

function mapApiOrder(r: any): Order {
  return {
    id: r.id,
    orderNumber: r.orderNumber,
    publicToken: r.publicToken,
    customerName: r.customer?.name || '',
    customerPhone: r.customer?.phone || '',
    status: r.status,
    rackLocation: r.rackLocation || undefined,
    totalAmount: Number(r.totalAmount),
    paidAmount: Number(r.paidAmount),
    paymentStatus: r.paymentStatus,
    paymentMode: r.paymentMode || undefined,
    expectedDeliveryAt: String(r.expectedDeliveryAt).split('T')[0],
    createdAt: r.createdAt,
    items: (r.items || []).map((i: any) => ({
      id: i.id,
      serviceId: i.serviceId,
      itemName: i.service?.itemName || '',
      serviceType: i.service?.serviceType || '',
      quantity: i.quantity,
      unitPrice: Number(i.unitPrice),
      tagCode: i.tagCode,
      damagePhotoUrl: i.damagePhotoUrl || undefined,
      itemNotes: i.itemNotes || undefined,
    })),
  };
}

export default function App() {
  const { theme, toggleTheme } = useTheme();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [booting, setBooting] = useState(true);
  const [tab, setTab] = useState<Tab>('pos');
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  const [trackingToken, setTrackingToken] = useState<string | null>(() => {
    const match = window.location.pathname.match(/^\/track\/(.+)$/);
    return match ? match[1] : null;
  });
  const [publicTrackData, setPublicTrackData] = useState<{
    order: Order;
    storeName: string;
    upiVpa: string;
  } | null>(null);

  const [services, setServices] = useState<ServiceItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [tenants, setTenants] = useState<TenantSummary[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [report, setReport] = useState<StoreReport | null>(null);
  const [reportRange, setReportRange] = useState<ReportRange>('today');
  const [customFrom, setCustomFrom] = useState(() => new Date().toISOString().split('T')[0]);
  const [customTo, setCustomTo] = useState(() => new Date().toISOString().split('T')[0]);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setBooting(false);
      return;
    }
    apiFetch<AuthUser>('/api/v1/auth/me')
      .then((u) => {
        setUser(u);
        setTab(u.role === 'SUPER_ADMIN' ? 'admin' : 'pos');
      })
      .catch(() => setStoredToken(null))
      .finally(() => setBooting(false));
  }, []);

  useEffect(() => {
    if (!trackingToken) {
      setPublicTrackData(null);
      return;
    }
    apiFetch<any>(`/api/v1/public/track/${trackingToken}`)
      .then((data) => {
        setPublicTrackData({
          order: mapApiOrder(data),
          storeName: data.tenant?.name || 'VastraDesk Store',
          upiVpa: data.tenant?.upiVpa || '',
        });
      })
      .catch(() => setPublicTrackData(null));
  }, [trackingToken]);

  const fetchReport = useCallback(
    async (range: ReportRange, from?: string, to?: string) => {
      const qs = new URLSearchParams({ range });
      if (range === 'custom' && from) qs.set('from', from);
      if (range === 'custom' && to) qs.set('to', to);
      const data = await apiFetch<StoreReport>(`/api/v1/store/reports?${qs.toString()}`);
      setReport(data);
    },
    [],
  );

  const refreshStoreData = useCallback(async (u: AuthUser) => {
    if (u.role === 'SUPER_ADMIN') {
      const t = await apiFetch<TenantSummary[]>('/api/v1/admin/tenants');
      setTenants(t);
    } else {
      const [svcs, ords] = await Promise.all([
        apiFetch<any[]>('/api/v1/store/services'),
        apiFetch<any[]>('/api/v1/pos/orders'),
      ]);
      setServices(svcs.map((s) => ({ ...s, basePrice: Number(s.basePrice) })));
      setOrders(ords.map(mapApiOrder));

      if (u.role === 'OWNER') {
        const [st, rep] = await Promise.all([
          apiFetch<StaffMember[]>('/api/v1/store/staff'),
          apiFetch<StoreReport>('/api/v1/store/reports?range=today'),
        ]);
        setStaff(st);
        setReport(rep);
      }
    }
  }, []);

  useEffect(() => {
    if (user) refreshStoreData(user).catch(() => {});
  }, [user, refreshStoreData]);

  useEffect(() => {
    const handleOnline = async () => {
      setIsOnline(true);
      if (user && user.role !== 'SUPER_ADMIN') {
        const synced = await flushOfflineOrders();
        if (synced > 0) refreshStoreData(user).catch(() => {});
      }
    };
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [user, refreshStoreData]);

  if (trackingToken) {
    if (!publicTrackData) {
      return (
        <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center text-sm text-slate-500 dark:text-slate-400">
          Loading order receipt...
        </div>
      );
    }
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 px-4 py-6">
        <PublicTrackPage
          order={publicTrackData.order}
          storeName={publicTrackData.storeName}
          upiVpa={publicTrackData.upiVpa}
          theme={theme}
          onToggleTheme={toggleTheme}
          onBack={user ? () => setTrackingToken(null) : undefined}
        />
      </div>
    );
  }

  if (booting) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center text-sm text-slate-500 dark:text-slate-400">
        Loading VastraDesk...
      </div>
    );
  }

  if (!user) {
    return (
      <LoginPage
        theme={theme}
        onToggleTheme={toggleTheme}
        onLogin={(loggedInUser) => {
          setUser(loggedInUser);
          setTab(loggedInUser.role === 'SUPER_ADMIN' ? 'admin' : 'pos');
        }}
      />
    );
  }

  const navItems: {
    id: Tab;
    label: string;
    mobileLabel: string;
    icon: React.ReactNode;
    roles: AuthUser['role'][];
  }[] = [
    {
      id: 'pos',
      label: 'New Bill (POS)',
      mobileLabel: 'New Bill',
      icon: <ShoppingBag className="w-4 h-4" />,
      roles: ['OWNER', 'STAFF'],
    },
    {
      id: 'orders',
      label: 'Orders & Racks',
      mobileLabel: 'Orders',
      icon: <ClipboardList className="w-4 h-4" />,
      roles: ['OWNER', 'STAFF'],
    },
    {
      id: 'catalog',
      label: 'Rate Card',
      mobileLabel: 'Rates',
      icon: <Tag className="w-4 h-4" />,
      roles: ['OWNER'],
    },
    {
      id: 'owner',
      label: 'Sales & Staff',
      mobileLabel: 'Sales',
      icon: <BarChart3 className="w-4 h-4" />,
      roles: ['OWNER'],
    },
    {
      id: 'admin',
      label: 'Super-Admin',
      mobileLabel: 'Stores',
      icon: <ShieldCheck className="w-4 h-4" />,
      roles: ['SUPER_ADMIN'],
    },
  ];

  const allowedNav = navItems.filter((item) => item.roles.includes(user.role));
  const activeOrdersCount = orders.filter((o) => o.status !== 'DELIVERED' && o.status !== 'CANCELLED').length;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col transition-colors duration-200">
      <header className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-3.5 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0 flex-1 md:flex-initial">
            <VastraDeskLogo className="w-8 h-8 md:w-9 md:h-9 shrink-0 shadow-sm rounded-xl" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="font-bold text-slate-900 dark:text-slate-100 text-sm md:text-base truncate">
                  {user.storeName}
                </p>
                <span className="md:hidden shrink-0 px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-bold">
                  {user.storeCode}
                </span>
              </div>
              <p className="hidden md:block text-[11px] text-slate-500 dark:text-slate-400 font-medium truncate">
                {user.name} · {user.storeCode} · Powered by VastraDesk
              </p>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-1">
            {allowedNav.map((item) => (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`px-3.5 py-2 rounded-xl text-sm font-medium flex items-center gap-2 transition-all whitespace-nowrap ${
                  tab === item.id
                    ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/80 dark:text-indigo-300 font-semibold'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {item.icon}
                {item.label}
                {item.id === 'orders' && activeOrdersCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-indigo-600 text-white text-[10px] font-bold">
                    {activeOrdersCount}
                  </span>
                )}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <ThemeToggle theme={theme} onToggle={toggleTheme} />
            <span
              className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-full text-[11px] sm:text-xs font-medium ${
                isOnline
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                  : 'bg-amber-50 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300'
              }`}
            >
              {isOnline ? <Wifi className="w-3 h-3 sm:w-3.5 sm:h-3.5" /> : <WifiOff className="w-3 h-3 sm:w-3.5 sm:h-3.5" />}
              <span className="hidden sm:inline">{isOnline ? 'Online' : 'Offline'}</span>
            </span>
            <button
              onClick={() => {
                setStoredToken(null);
                setUser(null);
              }}
              className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 active:scale-95 transition-all"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl w-full mx-auto px-3.5 sm:px-6 py-4 sm:py-6 pb-28 md:pb-8 flex-1">
        {tab === 'pos' && (
          <PosPage
            services={services}
            existingOrders={orders}
            storeCode={user.storeCode}
            isOnline={isOnline}
            nextSeq={orders.length + 1}
            onCreateOrder={async (apiPayload, optimisticOrder) => {
              const key = crypto.randomUUID();
              if (!navigator.onLine) {
                await queueOfflineOrder(key, apiPayload);
                setOrders((prev) => [optimisticOrder, ...prev]);
                return;
              }
              try {
                const created = await apiFetch<any>('/api/v1/pos/orders', {
                  method: 'POST',
                  headers: { 'Idempotency-Key': key },
                  body: JSON.stringify(apiPayload),
                });
                setOrders((prev) => [mapApiOrder(created), ...prev]);
                if (user.role === 'OWNER') fetchReport(reportRange, customFrom, customTo).catch(() => {});
              } catch {
                await queueOfflineOrder(key, apiPayload);
                setOrders((prev) => [optimisticOrder, ...prev]);
              }
            }}
          />
        )}

        {tab === 'orders' && (
          <OrdersPage
            orders={orders}
            userRole={user.role}
            onMarkReady={async (id, rack) => {
              const updated = await apiFetch<any>(`/api/v1/pos/orders/${id}/ready`, {
                method: 'PATCH',
                body: JSON.stringify({ rackLocation: rack }),
              });
              setOrders((prev) => prev.map((o) => (o.id === id ? mapApiOrder(updated) : o)));
            }}
            onCollectAndDeliver={async (id, mode, amountPaidNow) => {
              const updated = await apiFetch<any>(`/api/v1/pos/orders/${id}/deliver`, {
                method: 'POST',
                body: JSON.stringify({ paymentMode: mode, amountPaidNow, deliverNow: true }),
              });
              setOrders((prev) => prev.map((o) => (o.id === id ? mapApiOrder(updated) : o)));
              if (user.role === 'OWNER') fetchReport(reportRange, customFrom, customTo).catch(() => {});
            }}
            onCancelOrder={async (id) => {
              const updated = await apiFetch<any>(`/api/v1/pos/orders/${id}/cancel`, { method: 'PATCH' });
              setOrders((prev) => prev.map((o) => (o.id === id ? mapApiOrder(updated) : o)));
            }}
            onOpenTrack={(token) => setTrackingToken(token)}
          />
        )}

        {tab === 'catalog' && (
          <CatalogPage
            services={services}
            onAddService={async (s) => {
              const created = await apiFetch<any>('/api/v1/store/services', {
                method: 'POST',
                body: JSON.stringify(s),
              });
              setServices((prev) => [...prev, { ...created, basePrice: Number(created.basePrice) }]);
            }}
            onUpdatePrice={async (id, basePrice) => {
              await apiFetch(`/api/v1/store/services/${id}`, {
                method: 'PATCH',
                body: JSON.stringify({ basePrice }),
              });
              setServices((prev) => prev.map((s) => (s.id === id ? { ...s, basePrice } : s)));
            }}
            onToggleActive={async (id) => {
              const target = services.find((s) => s.id === id);
              if (!target) return;
              await apiFetch(`/api/v1/store/services/${id}`, {
                method: 'PATCH',
                body: JSON.stringify({ isActive: !target.isActive }),
              });
              setServices((prev) => prev.map((s) => (s.id === id ? { ...s, isActive: !s.isActive } : s)));
            }}
          />
        )}

        {tab === 'owner' && (
          <OwnerDashboardPage
            report={report}
            reportRange={reportRange}
            customFrom={customFrom}
            customTo={customTo}
            onChangeReportFilter={(range, from, to) => {
              setReportRange(range);
              if (from) setCustomFrom(from);
              if (to) setCustomTo(to);
              fetchReport(range, from || customFrom, to || customTo).catch(() => {});
            }}
            staff={staff}
            storeName={user.storeName}
            upiVpa={user.upiVpa}
            onAddStaff={async (name, phone, password) => {
              const created = await apiFetch<StaffMember>('/api/v1/store/staff', {
                method: 'POST',
                body: JSON.stringify({ name, phone, password }),
              });
              setStaff((prev) => [...prev, created]);
            }}
            onToggleStaff={async (id, isActive) => {
              await apiFetch(`/api/v1/store/staff/${id}`, {
                method: 'PATCH',
                body: JSON.stringify({ isActive }),
              });
              setStaff((prev) => prev.map((s) => (s.id === id ? { ...s, isActive } : s)));
            }}
            onSaveSettings={async (storeName, upiVpa) => {
              await apiFetch('/api/v1/store/settings', {
                method: 'PATCH',
                body: JSON.stringify({ name: storeName, upiVpa }),
              });
              setUser((prev) => (prev ? { ...prev, storeName, upiVpa } : prev));
            }}
            onChangePassword={async (currentPassword, newPassword) => {
              await apiFetch('/api/v1/auth/change-password', {
                method: 'POST',
                body: JSON.stringify({ currentPassword, newPassword }),
              });
            }}
          />
        )}

        {tab === 'admin' && (
          <AdminPage
            tenants={tenants}
            onOnboardStore={async (payload) => {
              const res = await apiFetch<{
                tenant: TenantSummary;
                credentials: CreatedStoreCredentials;
              }>('/api/v1/admin/tenants', {
                method: 'POST',
                body: JSON.stringify(payload),
              });
              setTenants((prev) => [res.tenant, ...prev]);
              return res.credentials;
            }}
            onUpdateTenant={async (id, patch) => {
              await apiFetch(`/api/v1/admin/tenants/${id}/subscription`, {
                method: 'PATCH',
                body: JSON.stringify(patch),
              });
              setTenants((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
            }}
          />
        )}
      </main>

      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200/90 dark:border-slate-800 shadow-[0_-4px_12px_rgba(15,23,42,0.04)]"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="grid grid-flow-col auto-cols-fr h-16 px-1">
          {allowedNav.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors ${
                  active
                    ? 'text-indigo-600 dark:text-indigo-400'
                    : 'text-slate-500 dark:text-slate-400 active:text-slate-900 dark:active:text-slate-100'
                }`}
              >
                {active && (
                  <span className="absolute top-0 w-8 h-0.5 rounded-full bg-indigo-600 dark:bg-indigo-400" />
                )}
                <div className="relative">
                  {item.icon}
                  {item.id === 'orders' && activeOrdersCount > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-indigo-600 text-white text-[9px] font-bold flex items-center justify-center">
                      {activeOrdersCount}
                    </span>
                  )}
                </div>
                <span>{item.mobileLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
