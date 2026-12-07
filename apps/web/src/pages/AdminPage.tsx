import React, { useState } from 'react';
import { Store, TrendingUp, MessageCircle, Plus, AlertTriangle, Copy, Check, KeyRound } from 'lucide-react';
import { TenantSummary, CreatedStoreCredentials } from '../types';

interface AdminPageProps {
  tenants: TenantSummary[];
  onOnboardStore: (payload: {
    name: string;
    ownerName: string;
    phone: string;
    upiVpa: string;
    planTier: 'STARTER' | 'PRO';
  }) => Promise<CreatedStoreCredentials>;
  onUpdateTenant: (id: string, patch: Partial<TenantSummary>) => Promise<void>;
}

export const AdminPage: React.FC<AdminPageProps> = ({
  tenants,
  onOnboardStore,
  onUpdateTenant,
}) => {
  const [name, setName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [phone, setPhone] = useState('');
  const [upiVpa, setUpiVpa] = useState('');
  const [planTier, setPlanTier] = useState<'STARTER' | 'PRO'>('STARTER');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [createdCreds, setCreatedCreds] = useState<CreatedStoreCredentials | null>(null);
  const [copied, setCopied] = useState(false);

  const mrr = tenants.reduce(
    (sum, t) => sum + (t.status === 'ACTIVE' ? (t.planTier === 'PRO' ? 899 : 499) : 0),
    0,
  );
  const totalOrders = tenants.reduce((sum, t) => sum + t.ordersCount, 0);

  const handleOnboard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !ownerName || !phone) return;
    setError(null);
    setSubmitting(true);
    try {
      const creds = await onOnboardStore({ name, ownerName, phone, upiVpa, planTier });
      setCreatedCreds(creds);
      setName('');
      setOwnerName('');
      setPhone('');
      setUpiVpa('');
    } catch (err: any) {
      setError(err.message || 'Failed to register store.');
    } finally {
      setSubmitting(false);
    }
  };

  const copyCredentials = () => {
    if (!createdCreds) return;
    const text = `VastraDesk Store Login\nStore: ${createdCreds.storeName} (${createdCreds.storeCode})\nLogin Mobile: ${createdCreds.loginPhone}\nDefault Password: ${createdCreds.defaultPassword}\n(Please change your password after signing in.)`;
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
          Super-Admin Control Plane
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Register dry cleaning stores, issue owner credentials, and monitor WhatsApp quotas.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="smooth-card p-5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-sm">
            <span>Monthly Recurring Revenue</span>
            <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-2">
            ₹{mrr.toLocaleString()}
          </p>
          <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-1">Active subscriptions</p>
        </div>
        <div className="smooth-card p-5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-sm">
            <span>Registered Stores</span>
            <Store className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-2">
            {tenants.length}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {tenants.filter((t) => t.status === 'ACTIVE').length} active
          </p>
        </div>
        <div className="smooth-card p-5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-sm">
            <span>Platform Orders Processed</span>
            <MessageCircle className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-2">
            {totalOrders}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Across all stores</p>
        </div>
      </div>

      <form onSubmit={handleOnboard} className="smooth-card p-5 space-y-4">
        <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
          Register New Dry Cleaning Store
        </h2>
        {error && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 text-xs font-medium">
            {error}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
          <input
            type="text"
            placeholder="Store Name & Area"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="px-3.5 py-2.5 text-base sm:text-sm bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
            required
          />
          <input
            type="text"
            placeholder="Owner Full Name"
            value={ownerName}
            onChange={(e) => setOwnerName(e.target.value)}
            className="px-3.5 py-2.5 text-base sm:text-sm bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
            required
          />
          <input
            type="tel"
            inputMode="numeric"
            placeholder="Owner Mobile (Login ID)"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="px-3.5 py-2.5 text-base sm:text-sm bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
            required
          />
          <input
            type="text"
            placeholder="Store UPI ID (optional)"
            value={upiVpa}
            onChange={(e) => setUpiVpa(e.target.value)}
            className="px-3.5 py-2.5 text-base sm:text-sm bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
          />
          <div className="flex gap-2">
            <select
              value={planTier}
              onChange={(e) => setPlanTier(e.target.value as 'STARTER' | 'PRO')}
              className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
            >
              <option value="STARTER">Starter</option>
              <option value="PRO">Pro</option>
            </select>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold rounded-xl px-4 py-2 flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> Register
            </button>
          </div>
        </div>
      </form>

      {createdCreds && (
        <div className="p-5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/60 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-200 font-semibold text-sm">
              <KeyRound className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              Store Registered! Share these login credentials with {createdCreds.ownerName}:
            </div>
            <button
              onClick={copyCredentials}
              className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold flex items-center gap-1.5"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy Credentials'}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
            <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-emerald-100 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">Store ID</p>
              <p className="font-bold text-slate-900 dark:text-slate-100">{createdCreds.storeCode}</p>
            </div>
            <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-emerald-100 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">Owner Login Mobile</p>
              <p className="font-bold text-slate-900 dark:text-slate-100">{createdCreds.loginPhone}</p>
            </div>
            <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-emerald-100 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">Default Password</p>
              <p className="font-bold text-indigo-700 dark:text-indigo-400 font-mono">
                {createdCreds.defaultPassword}
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="smooth-card overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-xs uppercase text-slate-500 dark:text-slate-400">
            <tr>
              <th className="px-5 py-3.5">Store</th>
              <th className="px-5 py-3.5">Plan</th>
              <th className="px-5 py-3.5">WhatsApp Quota</th>
              <th className="px-5 py-3.5">Orders</th>
              <th className="px-5 py-3.5 text-right">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {tenants.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-5 py-10 text-center text-slate-400">
                  No stores registered yet. Use the form above to onboard your first dry cleaner.
                </td>
              </tr>
            ) : (
              tenants.map((t) => {
                const pct = Math.min(100, Math.round((t.waUsedCurrent / t.waQuotaMonthly) * 100));
                return (
                  <tr key={t.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">{t.name}</p>
                        {t.isChurnRisk && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold bg-amber-50 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 px-2 py-0.5 rounded-full">
                            <AlertTriangle className="w-3 h-3" /> Low Activity
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {t.storeCode} · {t.phone} {t.upiVpa ? `· ${t.upiVpa}` : ''}
                      </p>
                    </td>
                    <td className="px-5 py-3.5">
                      <button
                        onClick={() =>
                          onUpdateTenant(t.id, {
                            planTier: t.planTier === 'PRO' ? 'STARTER' : 'PRO',
                            waQuotaMonthly: t.planTier === 'PRO' ? 800 : 2000,
                          })
                        }
                        className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950 text-xs font-semibold text-slate-700 dark:text-slate-200"
                      >
                        {t.planTier}
                      </button>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="w-36">
                        <div className="flex justify-between text-xs mb-1 text-slate-700 dark:text-slate-300">
                          <span>{t.waUsedCurrent}</span>
                          <span className="text-slate-400">/ {t.waQuotaMonthly}</span>
                        </div>
                        <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${pct > 80 ? 'bg-amber-500' : 'bg-indigo-600'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 font-semibold text-slate-800 dark:text-slate-200">
                      {t.ordersCount}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        onClick={() =>
                          onUpdateTenant(t.id, {
                            status: t.status === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED',
                          })
                        }
                        className={`px-3 py-1 rounded-full text-xs font-semibold ${
                          t.status === 'SUSPENDED'
                            ? 'bg-rose-50 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300'
                            : 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {t.status}
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
