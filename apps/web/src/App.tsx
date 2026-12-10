import React, { useEffect, useState } from 'react';
import { StoreHeader, PortalRoute } from './components/StoreHeader';
import { PosPage } from './pages/PosPage';
import { ServicesPricingPage } from './pages/ServicesPricingPage';
import { apiFetch } from './lib/apiClient';
import { ClipboardList, BarChart3, ArrowLeft } from 'lucide-react';

interface TenantSettings {
  id?: string;
  name?: string;
  storeCode?: string;
  staffName?: string;
  upiId?: string;
  expressFee?: number;
  gstEnabled?: boolean;
  gstRate?: number;
  gstInclusive?: boolean;
}

const DEFAULT_TENANT: TenantSettings = {
  name: 'VastraDesk Store',
  storeCode: 'ST01',
  staffName: 'Arun',
  expressFee: 40,
  gstEnabled: true,
  gstRate: 18,
  gstInclusive: true,
};

export function App() {
  const [activeRoute, setActiveRoute] = useState<PortalRoute>('pos');
  const [tenant, setTenant] = useState<TenantSettings>(DEFAULT_TENANT);
  const [lastCreatedOrder, setLastCreatedOrder] = useState<any | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch('/api/v1/store/settings')
      .then((res) => {
        if (!active || !res) return;
        const data = res?.tenant || res;
        setTenant((prev) => ({
          ...prev,
          ...data,
          expressFee:
            data?.expressFee !== undefined ? Number(data.expressFee) : prev.expressFee,
          gstRate: data?.gstRate !== undefined ? Number(data.gstRate) : prev.gstRate,
        }));
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      <StoreHeader
        activeRoute={activeRoute}
        onNavigate={setActiveRoute}
        staffName={tenant.staffName || 'Arun'}
        storeCode={tenant.storeCode || 'ST01'}
        isOnline={true}
        userName="Raju G."
      />

      <main>
        {activeRoute === 'pos' && (
          <PosPage
            tenant={tenant}
            onOrderCreatedRedirect={(createdOrder) => {
              setLastCreatedOrder(createdOrder);
              setActiveRoute('orders');
            }}
          />
        )}

        {activeRoute === 'pricing' && (
          <ServicesPricingPage
            tenant={tenant}
            onTenantUpdated={(updated) => setTenant((prev) => ({ ...prev, ...updated }))}
          />
        )}

        {activeRoute === 'orders' && (
          <div className="max-w-[1440px] mx-auto px-4 sm:px-7 py-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl sm:text-[28px] font-extrabold text-slate-900 tracking-tight">
                  Orders &amp; Racks
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                  Track garment service tags, rack assignments, and customer pickups
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveRoute('pos')}
                className="px-4 py-2 rounded-xl bg-[#4F46E5] hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Counter Billing</span>
              </button>
            </div>

            <div className="bg-white border border-slate-200/80 rounded-3xl p-6 shadow-2xs space-y-3">
              <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                <ClipboardList className="w-4 h-4 text-[#4F46E5]" />
                <span>
                  {lastCreatedOrder?.orderNumber
                    ? `Latest Order: ${lastCreatedOrder.orderNumber}`
                    : 'Active Store Queue'}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                {lastCreatedOrder
                  ? `Customer ${lastCreatedOrder.customer?.name || ''} (${
                      lastCreatedOrder.customer?.phone || ''
                    }) · Total ₹${lastCreatedOrder.totalAmount ?? ''}`
                  : 'Create an order on Counter Billing to send a WhatsApp receipt and assign rack slots.'}
              </p>
            </div>
          </div>
        )}

        {activeRoute === 'reports' && (
          <div className="max-w-[1440px] mx-auto px-4 sm:px-7 py-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl sm:text-[28px] font-extrabold text-slate-900 tracking-tight">
                  Reports &amp; Insights
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                  Daily billing volume, service mix, and advance/balance collections
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveRoute('pos')}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Counter Billing</span>
              </button>
            </div>

            <div className="bg-white border border-slate-200/80 rounded-3xl p-6 shadow-2xs flex items-center gap-3 text-xs text-slate-500">
              <BarChart3 className="w-5 h-5 text-[#4F46E5] shrink-0" />
              <span>
                Store analytics hook into your orders and rate card endpoints for{' '}
                <strong className="text-slate-800">{tenant.storeCode || 'ST01'}</strong>.
              </span>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;