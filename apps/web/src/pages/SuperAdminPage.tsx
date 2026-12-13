import React, { useEffect, useMemo, useState } from 'react';
import { VastraDeskWordmark } from '../components/VastraDeskWordmark';
import { getPlanTierVisual } from '../lib/planTierTheme';
import { SuperAdminAnalyticsTab } from '../components/SuperAdminAnalyticsTab';
import {
  Store,
  Plus,
  KeyRound,
  Loader2,
  LogOut,
  UserCog,
  Sun,
  Moon,
  Copy,
  Check,
  MessageCircle,
  ShoppingBag,
  RefreshCw,
  Pencil,
  Power,
  Users,
  Hash,
  X,
  Clock,
  Sparkles,
  CalendarClock,
  Calendar,
  BarChart3,
} from 'lucide-react';
import { apiFetch } from '../lib/apiClient';
import { ProfileModal } from '../components/ProfileModal';
import { toast } from '../components/Toast';

type AdminPlanTier = 'TRIAL' | 'STARTER' | 'GROWTH' | 'PRO';
type AdminBillingCycle = 'MONTHLY' | 'ANNUAL';

const PLAN_PRESETS: Record<
  AdminPlanTier,
  {
    name: string;
    monthlyPrice: number;
    annualPrice: number;
    label: string;
    waQuotaMonthly: number;
    maxStaffCount: number;
    staffLabel: string;
    defaultDays: number;
  }
> = {
  TRIAL: {
    name: '30-Day Free Trial',
    monthlyPrice: 0,
    annualPrice: 0,
    label: '30-Day Free Trial (150 WA · 1 Staff)',
    waQuotaMonthly: 150,
    maxStaffCount: 1,
    staffLabel: '1 Staff',
    defaultDays: 30,
  },
  STARTER: {
    name: 'Starter',
    monthlyPrice: 999,
    annualPrice: 9990,
    label: 'Starter ₹999/mo (800 WA · 1 Staff)',
    waQuotaMonthly: 800,
    maxStaffCount: 1,
    staffLabel: '1 Staff',
    defaultDays: 30,
  },
  GROWTH: {
    name: 'Growth',
    monthlyPrice: 1499,
    annualPrice: 14990,
    label: 'Growth ₹1,499/mo (2,500 WA · 5 Staff)',
    waQuotaMonthly: 2500,
    maxStaffCount: 5,
    staffLabel: '5 Staff',
    defaultDays: 30,
  },
  PRO: {
    name: 'Pro',
    monthlyPrice: 2499,
    annualPrice: 24990,
    label: 'Pro ₹2,499/mo (6,000 WA · Unlimited Staff)',
    waQuotaMonthly: 6000,
    maxStaffCount: 999,
    staffLabel: 'Unlimited Staff',
    defaultDays: 30,
  },
};

const QUOTA_PRESET_VALUES = [150, 800, 2500, 6000];

function formatPlanPriceBadge(
  tier: AdminPlanTier,
  cycle: AdminBillingCycle,
): string {
  if (tier === 'TRIAL') return 'Free · 30d';
  const preset = PLAN_PRESETS[tier];
  if (cycle === 'ANNUAL') {
    return `₹${preset.annualPrice.toLocaleString('en-IN')}/yr`;
  }
  return `₹${preset.monthlyPrice.toLocaleString('en-IN')}/mo`;
}

function formatShortDate(raw?: string | null): string {
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function getSubscriptionBadgeClass(status: string): string {
  switch (status) {
    case 'ACTIVE':
      return 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800';
    case 'TRIALING':
      return 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-800';
    case 'EXPIRED':
    case 'HALTED':
    case 'CANCELLED':
      return 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200/80 dark:border-rose-800';
    default:
      return 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700';
  }
}

interface SuperAdminPageProps {
  user: any;
  dark: boolean;
  onToggleDark: () => void;
  onUserUpdated: (nextUser: any) => void;
  onSwitchToStore?: (tenantId: string) => Promise<void>;
  onLogout: () => void;
}

export const SuperAdminPage: React.FC<SuperAdminPageProps> = ({
  user,
  dark,
  onToggleDark,
  onUserUpdated,
  onLogout,
}) => {
  const [profileOpen, setProfileOpen] = useState(false);

  const [owners, setOwners] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Register new Store & Store Owner form (Store Code auto-generated on server)
  const [storeName, setStoreName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('Owner@123');
  const [upiId, setUpiId] = useState('');
  const [planTier, setPlanTier] = useState<AdminPlanTier>('TRIAL');
  const [billingCycle, setBillingCycle] = useState<AdminBillingCycle>('MONTHLY');
  const [subscriptionNotes, setSubscriptionNotes] = useState('');
  const [creating, setCreating] = useState(false);

  // Styled WA Quota Modal state
  const [quotaTargetOwner, setQuotaTargetOwner] = useState<any | null>(null);
  const [quotaInput, setQuotaInput] = useState('800');
  const [savingQuota, setSavingQuota] = useState(false);

  // Inline Edit Store Owner
  const [editingOwnerId, setEditingOwnerId] = useState<string | null>(null);
  const [editOwnerName, setEditOwnerName] = useState('');
  const [editOwnerPhone, setEditOwnerPhone] = useState('');
  const [savingOwnerEdit, setSavingOwnerEdit] = useState(false);

  // Shared credentials banner
  const [sharedCred, setSharedCred] = useState<{
    title: string;
    phone: string;
    password: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [adminTab, setAdminTab] = useState<'stores' | 'analytics'>('stores');

  const nextAutoStoreCode = useMemo(() => {
    let maxNum = 0;
    const existing = new Set<string>();
    for (const o of owners) {
      const code = String(o.storeCode || '').trim().toUpperCase();
      if (code) existing.add(code);
      const match = code.match(/^ST(\d+)$/);
      if (match) {
        const num = parseInt(match[1], 10);
        if (!Number.isNaN(num) && num > maxNum) maxNum = num;
      }
    }
    let nextNum = Math.max(maxNum + 1, owners.length + 1);
    let candidate = `ST${String(nextNum).padStart(2, '0')}`;
    while (existing.has(candidate)) {
      nextNum += 1;
      candidate = `ST${String(nextNum).padStart(2, '0')}`;
    }
    return candidate;
  }, [owners]);

  const stats = useMemo(() => {
    const nowMs = Date.now();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

    let trialCount = 0;
    let activeSubscribersCount = 0;
    let expiredCount = 0;
    let activeLoginsCount = 0;

    const expiringSchedule: Array<{
      id: string;
      storeName: string;
      storeCode: string;
      ownerName: string;
      tier: string;
      expiryRaw: string;
      expiryMs: number;
      daysLeft: number;
    }> = [];

    for (const o of owners) {
      const tier = String(o.planTier || 'TRIAL').toUpperCase();
      const subStatus = String(
        o.subscriptionStatus || (tier === 'TRIAL' ? 'TRIALING' : 'ACTIVE'),
      ).toUpperCase();

      if (o.isActive) activeLoginsCount++;

      const isTrial = tier === 'TRIAL' || subStatus === 'TRIALING';
      const expiryRaw = isTrial ? o.trialEndsAt : o.currentPeriodEnd;
      const expiryMs = expiryRaw ? new Date(expiryRaw).getTime() : NaN;

      if (subStatus === 'EXPIRED' || (!Number.isNaN(expiryMs) && nowMs > expiryMs)) {
        expiredCount++;
      } else if (isTrial) {
        trialCount++;
      } else {
        activeSubscribersCount++;
      }

      if (expiryRaw && !Number.isNaN(expiryMs)) {
        const daysLeft = Math.ceil((expiryMs - nowMs) / (24 * 60 * 60 * 1000));
        expiringSchedule.push({
          id: o.id,
          storeName: o.storeName || 'Store',
          storeCode: o.storeCode || '',
          ownerName: o.name || 'Owner',
          tier: isTrial ? 'FREE TRIAL' : tier,
          expiryRaw,
          expiryMs,
          daysLeft,
        });
      }
    }

    expiringSchedule.sort((a, b) => a.expiryMs - b.expiryMs);
    const expiringWithin7Days = expiringSchedule.filter(
      (item) => item.expiryMs >= nowMs && item.expiryMs - nowMs <= sevenDaysMs,
    ).length;

    const nextExpiry =
      expiringSchedule.find((item) => item.expiryMs >= nowMs) || expiringSchedule[0] || null;

    return {
      totalStores: owners.length,
      trialCount,
      activeSubscribersCount,
      expiredCount,
      activeLoginsCount,
      suspendedCount: Math.max(0, owners.length - activeLoginsCount),
      expiringWithin7Days,
      nextExpiry,
      expiringSchedule: expiringSchedule.slice(0, 6),
    };
  }, [owners]);

  const loadOwners = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch('/api/v1/admin/owners');
      setOwners(Array.isArray(data) ? data : []);
    } catch (err: any) {
      const msg = err?.message || 'Could not load registered store owners.';
      setError(msg);
      toast.error('Load Failed', msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOwners();
  }, []);

  const handleCreateTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError(null);
    try {
      const preset = PLAN_PRESETS[planTier];
      const now = new Date();
      const durationDays =
        planTier === 'TRIAL'
          ? 30
          : billingCycle === 'ANNUAL'
            ? 365
            : 30;
      const periodEndIso = new Date(
        now.getTime() + durationDays * 24 * 60 * 60 * 1000,
      ).toISOString();

      const res = await apiFetch('/api/v1/admin/tenants', {
        method: 'POST',
        body: JSON.stringify({
          storeName,
          ownerName,
          ownerPhone,
          ownerPassword,
          upiId,
          planTier,
          billingCycle,
          subscriptionStatus: planTier === 'TRIAL' ? 'TRIALING' : 'ACTIVE',
          trialEndsAt: planTier === 'TRIAL' ? periodEndIso : null,
          currentPeriodStart: planTier === 'TRIAL' ? null : now.toISOString(),
          currentPeriodEnd: planTier === 'TRIAL' ? null : periodEndIso,
          waQuotaMonthly: preset.waQuotaMonthly,
          maxStaffCount: preset.maxStaffCount,
          subscriptionNotes: subscriptionNotes.trim() || undefined,
        }),
      });
      const assignedCode = res?.tenant?.storeCode || nextAutoStoreCode;
      setSharedCred({
        title: `${storeName} (${assignedCode}) · ${ownerName} · ${preset.name} (${formatPlanPriceBadge(
          planTier,
          billingCycle,
        )})`,
        phone: ownerPhone,
        password: res?.temporaryPassword || ownerPassword,
      });
      toast.success(
        'Store Owner Registered',
        `${ownerName} (${storeName} · ${assignedCode}) onboarded on ${preset.name}.`,
      );
      setStoreName('');
      setOwnerName('');
      setOwnerPhone('');
      setOwnerPassword('Owner@123');
      setUpiId('');
      setPlanTier('TRIAL');
      setBillingCycle('MONTHLY');
      setSubscriptionNotes('');
      await loadOwners();
    } catch (err: any) {
      const msg = err?.message || 'Could not register store owner.';
      setError(msg);
      toast.error('Registration Failed', msg);
    } finally {
      setCreating(false);
    }
  };

  const startEditOwner = (owner: any) => {
    setEditingOwnerId(owner.id);
    setEditOwnerName(owner.name);
    setEditOwnerPhone(owner.phone);
  };

  const handleSaveOwnerEdit = async (ownerId: string) => {
    setSavingOwnerEdit(true);
    try {
      await apiFetch(`/api/v1/admin/users/${ownerId}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: editOwnerName, phone: editOwnerPhone }),
      });
      setEditingOwnerId(null);
      toast.success('Store Owner Updated', `${editOwnerName} (${editOwnerPhone}) saved.`);
      await loadOwners();
    } catch (err: any) {
      toast.error('Update Failed', err?.message || 'Could not update store owner.');
    } finally {
      setSavingOwnerEdit(false);
    }
  };

  const handleToggleOwnerActive = async (owner: any) => {
    setBusyId(owner.id);
    try {
      const nextActive = !owner.isActive;
      await apiFetch(`/api/v1/admin/users/${owner.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: nextActive }),
      });
      toast.success(
        nextActive ? 'Store Access Restored' : 'Store Suspended',
        `${owner.name} (${owner.storeName}) is now ${nextActive ? 'active' : 'suspended'}.`,
      );
      await loadOwners();
    } catch (err: any) {
      toast.error('Status Update Failed', err?.message || 'Could not update owner status.');
    } finally {
      setBusyId(null);
    }
  };

  const openQuotaModal = (owner: any) => {
    setQuotaTargetOwner(owner);
    setQuotaInput(String(owner.waQuotaMonthly || 150));
  };

  const handleConfirmUpdateQuota = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quotaTargetOwner) return;

    const nextQuota = Math.floor(Number(quotaInput));
    if (Number.isNaN(nextQuota) || nextQuota < 0) {
      toast.error('Invalid Quota', 'Enter a valid non-negative monthly WhatsApp quota.');
      return;
    }

    const owner = quotaTargetOwner;
    setSavingQuota(true);
    setBusyId(owner.tenantId);
    try {
      await apiFetch(`/api/v1/admin/tenants/${owner.tenantId}`, {
        method: 'PATCH',
        body: JSON.stringify({ waQuotaMonthly: nextQuota }),
      });
      toast.success(
        'WhatsApp Quota Updated',
        `${owner.storeName} quota set to ${nextQuota.toLocaleString('en-IN')} messages/month.`,
      );
      setQuotaTargetOwner(null);
      await loadOwners();
    } catch (err: any) {
      toast.error('Quota Update Failed', err?.message || 'Could not update quota.');
    } finally {
      setSavingQuota(false);
      setBusyId(null);
    }
  };

  const handleResetOwnerPassword = async (owner: any) => {
    const newPwd = window.prompt(
      `Enter new password for ${owner.name} (${owner.phone} · ${owner.storeName}):`,
      'Owner@123',
    );
    if (!newPwd || newPwd.trim().length < 6) {
      if (newPwd !== null) {
        toast.error('Invalid Password', 'Password must be at least 6 characters.');
      }
      return;
    }
    setBusyId(owner.id);
    try {
      const res = await apiFetch(`/api/v1/admin/users/${owner.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ newPassword: newPwd.trim() }),
      });
      setSharedCred({
        title: `${owner.storeName} (${owner.storeCode}) · ${res.name}`,
        phone: res.phone,
        password: res.newPassword,
      });
      toast.success('Owner Password Reset', `Password updated for ${res.name} (${res.phone}).`);
    } catch (err: any) {
      toast.error('Password Reset Failed', err?.message || 'Could not reset password.');
    } finally {
      setBusyId(null);
    }
  };

  const copyShared = async () => {
    if (!sharedCred) return;
    const text = `VastraDesk Store Owner Login (${sharedCred.title})\nMobile / Login ID: ${sharedCred.phone}\nPassword: ${sharedCred.password}\nPortal: https://vastradesk.co.in`;
    await navigator.clipboard.writeText(text).catch(() => {});
    setCopied(true);
    toast.success('Credentials Copied', 'Ready to paste and share with the store owner.');
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Top Bar */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200/80 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-7 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/favicon.svg"
              alt="VastraDesk"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl object-contain shrink-0 shadow-2xs"
            />
            <div className="min-w-0">
              <p className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white tracking-tight truncate">
                <VastraDeskWordmark /> Super Admin
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleDark}
              className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 transition"
              title="Toggle theme"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setProfileOpen(true)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 text-xs font-bold inline-flex items-center gap-1.5 transition"
            >
              <UserCog className="w-4 h-4 text-[#4F46E5]" />
              <span className="hidden sm:inline">Admin Account</span>
            </button>

            <button
              type="button"
              onClick={onLogout}
              aria-label="Sign Out"
              className="px-2.5 sm:px-3.5 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 text-rose-600 text-xs font-bold inline-flex items-center gap-1.5 transition"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-7 py-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs">
            <button
              type="button"
              onClick={() => setAdminTab('stores')}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 transition ${
                adminTab === 'stores'
                  ? 'bg-[#4F46E5] text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Store className="w-3.5 h-3.5" />
              <span>Stores &amp; Plans</span>
            </button>
            <button
              type="button"
              onClick={() => setAdminTab('analytics')}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 transition ${
                adminTab === 'analytics'
                  ? 'bg-[#4F46E5] text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Visitor Analytics</span>
            </button>
          </div>
        </div>

        {adminTab === 'analytics' ? (
          <SuperAdminAnalyticsTab />
        ) : (
          <>
        {error && (
          <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 text-rose-700 text-xs font-semibold">
            {error}
          </div>
        )}

        {sharedCred && (
          <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-extrabold text-emerald-900 dark:text-emerald-200">
                Store Owner Credentials Ready · {sharedCred.title}
              </p>
              <p className="text-xs text-emerald-700 dark:text-emerald-300 mt-0.5 tabular-nums">
                Login Mobile: <strong>{sharedCred.phone}</strong> · Password:{' '}
                <strong>{sharedCred.password}</strong>
              </p>
            </div>
            <button
              type="button"
              onClick={copyShared}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied!' : 'Copy & Share'}
            </button>
          </div>
        )}

        {/* Business Overview KPI Strip */}
        <section
          aria-label="Business Overview"
          className="grid grid-cols-1 md:grid-cols-3 gap-4 tabular-nums"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-2xs flex flex-col justify-between space-y-3">
            <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
              <span>Free Trial Stores</span>
              <span className="w-9 h-9 rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 flex items-center justify-center">
                <Clock className="w-4 h-4" />
              </span>
            </div>
            <div className="flex items-baseline gap-2.5">
              <p className="text-2xl sm:text-[28px] font-extrabold text-slate-900 dark:text-white">
                {stats.trialCount}
              </p>
              <span className="px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 text-[11px] font-bold">
                {stats.expiringWithin7Days} expiring in 7d
              </span>
            </div>
            <p className="text-xs text-slate-500">
              {stats.nextExpiry
                ? `Next trial expiry: ${stats.nextExpiry.storeName} (${formatShortDate(
                    stats.nextExpiry.expiryRaw,
                  )})`
                : '30-day free trial pipeline'}
            </p>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-2xs flex flex-col justify-between space-y-3">
            <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
              <span>Paid Subscribers</span>
              <span className="w-9 h-9 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-[#4F46E5] flex items-center justify-center">
                <Sparkles className="w-4 h-4" />
              </span>
            </div>
            <div className="flex items-baseline gap-2.5">
              <p className="text-2xl sm:text-[28px] font-extrabold text-[#4F46E5] dark:text-indigo-400">
                {stats.activeSubscribersCount}
              </p>
              <span className="px-2.5 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-[11px] font-bold">
                {stats.expiredCount} expired
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Active Starter, Growth &amp; Pro store accounts
            </p>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-2xs flex flex-col justify-between space-y-3">
            <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
              <span>Total Stores &amp; Access</span>
              <span className="w-9 h-9 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 flex items-center justify-center">
                <Users className="w-4 h-4" />
              </span>
            </div>
            <div className="flex items-baseline gap-2.5">
              <p className="text-2xl sm:text-[28px] font-extrabold text-slate-900 dark:text-white">
                {stats.totalStores}
              </p>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold">
                {stats.activeLoginsCount} active
              </span>
            </div>
            <p className="text-xs text-slate-500">
              {stats.suspendedCount} suspended store logins
            </p>
          </div>
        </section>

        {/* Trial & Subscription Expiry Schedule */}
        {!loading && stats.expiringSchedule.length > 0 && (
          <section
            aria-label="Trial and Subscription Expiry Dates"
            className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-2xs space-y-3 tabular-nums"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-amber-600" />
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Trial &amp; Subscription Renewal Schedule
                </h2>
              </div>
              <span className="text-[11px] font-semibold text-slate-500">
                Sorted by nearest end date
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {stats.expiringSchedule.map((item) => {
                const isExpired = item.daysLeft < 0;
                return (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-800/40 px-4 py-3 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-extrabold text-slate-900 dark:text-white truncate">
                        {item.storeName}{' '}
                        <span className="text-[11px] font-bold text-[#4F46E5]">
                          ({item.storeCode})
                        </span>
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {item.tier} · {item.ownerName}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-extrabold text-slate-900 dark:text-slate-100">
                        {formatShortDate(item.expiryRaw)}
                      </p>
                      <p
                        className={`text-[10px] font-bold ${
                          isExpired
                            ? 'text-rose-600'
                            : item.daysLeft <= 7
                              ? 'text-amber-600'
                              : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {isExpired
                          ? `Expired ${Math.abs(item.daysLeft)}d ago`
                          : item.daysLeft === 0
                            ? 'Expires today'
                            : `${item.daysLeft}d remaining`}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Register New Store & Store Owner */}
        <form
          onSubmit={handleCreateTenant}
          className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 shadow-2xs space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Store className="w-4 h-4 text-[#4F46E5]" />
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                Register New Store &amp; Store Owner
              </h2>
            </div>

            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/70 border border-indigo-200/80 dark:border-indigo-800 text-[#4338CA] dark:text-indigo-300 text-xs font-bold tabular-nums">
              <Hash className="w-3.5 h-3.5" />
              Auto Store Code: {nextAutoStoreCode}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <input
              type="text"
              required
              placeholder="Store Name (e.g. ShivaCleaners)"
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 text-xs font-medium"
            />
            <input
              type="text"
              required
              placeholder="Store Owner Full Name"
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 text-xs font-medium"
            />
            <input
              type="tel"
              required
              maxLength={10}
              placeholder="Owner 10-digit Mobile"
              value={ownerPhone}
              onChange={(e) => setOwnerPhone(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 text-xs font-medium tabular-nums"
            />
            <input
              type="text"
              required
              minLength={6}
              placeholder="Initial Owner Password"
              value={ownerPassword}
              onChange={(e) => setOwnerPassword(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 text-xs font-medium"
            />
            <input
              type="text"
              placeholder="Store UPI ID (optional)"
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 text-xs font-medium"
            />
            <div className="px-3.5 py-2.5 rounded-xl border border-dashed border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800/40 flex items-center justify-between text-xs text-slate-500">
              <span>Store Code (Auto-generated)</span>
              <span className="font-extrabold text-[#4F46E5] dark:text-indigo-400 tabular-nums">
                {nextAutoStoreCode}
              </span>
            </div>
          </div>

          {/* Business Model & Subscription Plan Cards */}
          <div className="space-y-3 pt-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Select Business Model &amp; Plan
              </span>

              <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setBillingCycle('MONTHLY')}
                  className={`px-3 py-1 rounded-lg font-bold transition ${
                    billingCycle === 'MONTHLY'
                      ? 'bg-[#4F46E5] text-white shadow-2xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Monthly (30d)
                </button>
                <button
                  type="button"
                  onClick={() => setBillingCycle('ANNUAL')}
                  className={`px-3 py-1 rounded-lg font-bold transition ${
                    billingCycle === 'ANNUAL'
                      ? 'bg-[#4F46E5] text-white shadow-2xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Annual (365d)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
              {(['TRIAL', 'STARTER', 'GROWTH', 'PRO'] as AdminPlanTier[]).map((tier) => {
                const info = PLAN_PRESETS[tier];
                const tv = getPlanTierVisual(tier);
                const selected = planTier === tier;
                const priceBadge = formatPlanPriceBadge(tier, billingCycle);
                return (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => setPlanTier(tier)}
                    className={`text-left p-4 rounded-2xl border transition flex flex-col justify-between gap-2 ${
                      selected ? tv.cardSelectedClass : tv.cardClass
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                        {tv.emoji && <span>{tv.emoji}</span>}
                        <span>{info.name}</span>
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold tabular-nums ${
                          selected ? tv.buttonClass : tv.badgeClass
                        }`}
                      >
                        {priceBadge}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-700 tabular-nums">
                      {info.waQuotaMonthly.toLocaleString('en-IN')} WA/mo · {info.staffLabel}
                    </p>
                  </button>
                );
              })}
            </div>

            <input
              type="text"
              placeholder="Subscription / Payment Notes (optional)"
              value={subscriptionNotes}
              onChange={(e) => setSubscriptionNotes(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 text-xs"
            />
          </div>

          <button
            type="submit"
            disabled={creating}
            className="px-5 py-2.5 rounded-xl bg-[#4F46E5] hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60 transition"
          >
            {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            {creating ? 'Registering Store Owner...' : 'Register Store & Owner'}
          </button>
        </form>

        {/* Registered Store Owners Directory */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 shadow-2xs space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-[#4F46E5] flex items-center justify-center">
                <Users className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Registered Store Owners ({owners.length})
                </h2>
                <p className="text-[11px] text-slate-500">
                  Per-store WhatsApp quota usage, registration dates &amp; account controls
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={loadOwners}
              disabled={loading}
              className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 transition"
              title="Refresh list"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-[#4F46E5]' : ''}`} />
            </button>
          </div>

          {loading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-[#4F46E5]" />
              Loading registered store owners...
            </div>
          ) : owners.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              No registered store owners found. Use the form above to register a store and owner.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {owners.map((owner) => {
                const isEditing = editingOwnerId === owner.id;
                const activePlan = String(owner.planTier || 'TRIAL').toUpperCase();
                const subStatus = String(
                  owner.subscriptionStatus || (activePlan === 'TRIAL' ? 'TRIALING' : 'ACTIVE'),
                ).toUpperCase();
                const registeredDateStr = formatShortDate(
                  owner.createdAt || owner.tenant?.createdAt,
                );
                const expiryDate =
                  activePlan === 'TRIAL' ? owner.trialEndsAt : owner.currentPeriodEnd;

                const waUsed = Math.max(
                  0,
                  Number(owner.whatsappSentCount ?? owner.waUsedCurrent ?? 0),
                );
                const waQuota = Math.max(0, Number(owner.waQuotaMonthly ?? 150));
                const waRemaining = Math.max(0, waQuota - waUsed);
                const waUsagePct =
                  waQuota > 0 ? Math.min(100, Math.round((waUsed / waQuota) * 100)) : 0;

                return (
                  <div
                    key={owner.id}
                    className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-5 shadow-2xs flex flex-col justify-between gap-4 transition hover:border-slate-300 dark:hover:border-slate-700"
                  >
                    {isEditing ? (
                      <div className="space-y-3">
                        <p className="text-xs font-extrabold text-[#4F46E5]">
                          Edit Store Owner ({owner.storeName} · {owner.storeCode})
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <input
                            type="text"
                            value={editOwnerName}
                            onChange={(e) => setEditOwnerName(e.target.value)}
                            className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 text-xs font-semibold"
                          />
                          <input
                            type="tel"
                            maxLength={10}
                            value={editOwnerPhone}
                            onChange={(e) => setEditOwnerPhone(e.target.value)}
                            className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 text-xs font-semibold tabular-nums"
                          />
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={savingOwnerEdit}
                            onClick={() => handleSaveOwnerEdit(owner.id)}
                            className="px-3.5 py-1.5 rounded-xl bg-[#4F46E5] text-white text-xs font-bold inline-flex items-center gap-1"
                          >
                            {savingOwnerEdit && <Loader2 className="w-3 h-3 animate-spin" />}
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingOwnerId(null)}
                            className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        {/* Top Meta Row: Store Code + Plan/Status Badges + Orders Count */}
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="px-2.5 py-0.5 rounded-lg bg-[#EEF2FF] dark:bg-indigo-950 text-[#4338CA] dark:text-indigo-300 text-[11px] font-extrabold tabular-nums">
                                {owner.storeCode}
                              </span>
                              <span className={`px-2.5 py-0.5 rounded-lg text-[10px] font-extrabold inline-flex items-center gap-1 ${getPlanTierVisual(activePlan).badgeClass}`}>
                                {getPlanTierVisual(activePlan).emoji && (
                                  <span>{getPlanTierVisual(activePlan).emoji}</span>
                                )}
                                <span>{activePlan}</span>
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full border text-[10px] font-extrabold ${getSubscriptionBadgeClass(
                                  subStatus,
                                )}`}
                              >
                                {subStatus}
                              </span>
                            </div>

                            <h3 className="text-base font-extrabold text-slate-900 dark:text-white truncate pt-0.5">
                              {owner.name}
                            </h3>
                            <p className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                              <strong>
                                {getPlanTierVisual(activePlan).emoji
                                  ? `${getPlanTierVisual(activePlan).emoji} `
                                  : ''}
                                {owner.storeName}
                              </strong>{' '}·{' '}
                              <span className="text-slate-500">{owner.phone}</span>
                            </p>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                              <span className="inline-flex items-center gap-1 font-semibold">
                                <Calendar className="w-3 h-3 text-[#4F46E5]" />
                                <span>Registered: {registeredDateStr}</span>
                              </span>
                              {expiryDate && (
                                <span className="font-medium">
                                  · {activePlan === 'TRIAL' ? 'Trial Ends' : 'Ends'}:{' '}
                                  <strong className="text-slate-700 dark:text-slate-200">
                                    {formatShortDate(expiryDate)}
                                  </strong>
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#F8FAFC] dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold shrink-0 tabular-nums">
                            <ShoppingBag className="w-3.5 h-3.5 text-[#4F46E5]" />
                            <span>{owner.ordersCount} orders</span>
                          </div>
                        </div>

                        {/* Per-Store WhatsApp Quota Usage Box */}
                        <div className="rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/25 border border-emerald-200/70 dark:border-emerald-900/70 p-3.5 space-y-2 tabular-nums">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="inline-flex items-center gap-1.5 font-extrabold text-emerald-900 dark:text-emerald-200">
                              <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                              <span>WhatsApp Quota Used</span>
                            </span>
                            <span className="font-extrabold text-emerald-800 dark:text-emerald-300">
                              {waUsed.toLocaleString('en-IN')} / {waQuota.toLocaleString('en-IN')}{' '}
                              <span className="text-[11px] font-semibold text-emerald-700/80 dark:text-emerald-400">
                                ({waRemaining.toLocaleString('en-IN')} left)
                              </span>
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-emerald-100 dark:bg-emerald-950 overflow-hidden">
                            <div
                              style={{ width: `${waUsagePct}%` }}
                              className={`h-full rounded-full transition-all ${
                                waUsagePct >= 90 ? 'bg-amber-500' : 'bg-emerald-600'
                              }`}
                            />
                          </div>
                        </div>

                        {/* Bottom Controls: Grouped Store Ops (Left) & Account Access (Right) */}
                        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busyId === owner.tenantId}
                              onClick={() => openQuotaModal(owner)}
                              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 transition"
                            >
                              WA Quota
                            </button>

                            <button
                              type="button"
                              onClick={() => startEditOwner(owner)}
                              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition"
                              title="Edit Owner Details"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={busyId === owner.id}
                              onClick={() => handleResetOwnerPassword(owner)}
                              className="px-3 py-1.5 rounded-xl bg-[#4F46E5] hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
                            >
                              <KeyRound className="w-3.5 h-3.5" />
                              <span>Reset Password</span>
                            </button>

                            <button
                              type="button"
                              role="switch"
                              aria-checked={!owner.isActive}
                              disabled={busyId === owner.id}
                              onClick={() => handleToggleOwnerActive(owner)}
                              className={`px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-2 transition ${
                                owner.isActive
                                  ? 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700'
                                  : 'bg-rose-50/90 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                              }`}
                            >
                              <Power
                                className={`w-3.5 h-3.5 ${
                                  owner.isActive ? 'text-slate-500' : 'text-rose-600'
                                }`}
                              />
                              <span>{owner.isActive ? 'Suspend' : 'Suspended'}</span>
                              <span
                                className={`relative inline-flex h-4 w-7 shrink-0 rounded-full transition-colors ${
                                  !owner.isActive ? 'bg-rose-600' : 'bg-slate-300 dark:bg-slate-600'
                                }`}
                              >
                                <span
                                  className={`inline-block h-3 w-3 mt-0.5 rounded-full bg-white transition-transform ${
                                    !owner.isActive ? 'translate-x-3.5' : 'translate-x-0.5'
                                  }`}
                                />
                              </span>
                            </button>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
          </>
        )}
      </main>

      {/* Styled Monthly WhatsApp Quota Modal */}
      {quotaTargetOwner && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleConfirmUpdateQuota}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3.5">
              <div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Monthly WhatsApp Quota
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  <strong>{quotaTargetOwner.storeName}</strong> ({quotaTargetOwner.storeCode}) ·{' '}
                  {String(quotaTargetOwner.planTier || 'TRIAL').toUpperCase()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQuotaTargetOwner(null)}
                aria-label="Close modal"
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                Plan Quota Presets
              </label>
              <div className="grid grid-cols-4 gap-2">
                {QUOTA_PRESET_VALUES.map((q) => {
                  const active = Number(quotaInput) === q;
                  return (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setQuotaInput(String(q))}
                      className={`py-2 rounded-xl text-xs font-extrabold border transition tabular-nums ${
                        active
                          ? 'bg-[#4F46E5] text-white border-[#4F46E5]'
                          : 'bg-[#F8FAFC] dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {q.toLocaleString('en-IN')}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                Messages per Month
              </label>
              <input
                type="number"
                min={0}
                max={500000}
                required
                value={quotaInput}
                onChange={(e) => setQuotaInput(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 text-sm font-bold text-slate-900 dark:text-white tabular-nums"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setQuotaTargetOwner(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingQuota}
                className="px-4 py-2 rounded-xl bg-[#4F46E5] hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                {savingQuota && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Save Quota</span>
              </button>
            </div>
          </form>
        </div>
      )}

      <ProfileModal
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        user={user}
        tenant={null}
        onUpdated={(nextU) => onUserUpdated(nextU)}
      />
    </div>
  );
};