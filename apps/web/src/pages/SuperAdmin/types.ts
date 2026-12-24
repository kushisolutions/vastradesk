export type AdminPlanTier = 'TRIAL' | 'STARTER' | 'GROWTH' | 'PRO';
export type AdminBillingCycle = 'MONTHLY' | 'ANNUAL';
export type AdminViewTab = 'stores' | 'renewals' | 'analytics';
export type DirectoryFilter = 'ALL' | 'TRIAL' | 'PAID' | 'EXPIRING_7D' | 'EXPIRED' | 'SUSPENDED';
export type SortField = 'RECENT' | 'RENEWAL' | 'ORDERS' | 'WA_USAGE';

export interface SuperAdminPageProps {
  user: any;
  dark: boolean;
  onToggleDark: () => void;
  onUserUpdated: (nextUser: any) => void;
  onSwitchToStore?: (tenantId: string) => Promise<void>;
  onLogout: () => void;
}

export interface SharedCredentials {
  title: string;
  username?: string;
  phone: string;
  password: string;
  activationCode?: string;
  deliveryMode?: string;
}

export interface EnrichedOwnerRow {
  raw: any;
  plan: any;
  monthlyQuota: number;
  addonRemaining: number;
  waUsed: number;
  totalQuota: number;
  waRemaining: number;
  waUsagePct: number;
  daysLeft: number | null;
  isExpiring7d: boolean;
}

export const PLAN_PRESETS: Record<
  AdminPlanTier,
  {
    name: string;
    monthlyPrice: number;
    annualPrice: number;
    waQuotaMonthly: number;
    maxStaffCount: number;
    staffLabel: string;
    defaultDays: number;
  }
> = {
  TRIAL: {
    name: 'Free Trial',
    monthlyPrice: 0,
    annualPrice: 0,
    waQuotaMonthly: 150,
    maxStaffCount: 1,
    staffLabel: '1 Staff',
    defaultDays: 30,
  },
  STARTER: {
    name: 'Starter',
    monthlyPrice: 999,
    annualPrice: 9990,
    waQuotaMonthly: 800,
    maxStaffCount: 1,
    staffLabel: '1 Staff',
    defaultDays: 30,
  },
  GROWTH: {
    name: 'Growth',
    monthlyPrice: 1499,
    annualPrice: 14990,
    waQuotaMonthly: 2500,
    maxStaffCount: 5,
    staffLabel: '5 Staff',
    defaultDays: 30,
  },
  PRO: {
    name: 'Pro',
    monthlyPrice: 2499,
    annualPrice: 24990,
    waQuotaMonthly: 6000,
    maxStaffCount: 999,
    staffLabel: 'Unlimited Staff',
    defaultDays: 30,
  },
};

export const QUOTA_PRESET_VALUES = [150, 800, 2500, 6000];

export function formatPlanPriceBadge(tier: AdminPlanTier, cycle: AdminBillingCycle): string {
  if (tier === 'TRIAL') return 'Free · 30d';
  const preset = PLAN_PRESETS[tier];
  if (cycle === 'ANNUAL') {
    return `₹${preset.annualPrice.toLocaleString('en-IN')}/yr`;
  }
  return `₹${preset.monthlyPrice.toLocaleString('en-IN')}/mo`;
}

export function formatShortDate(raw?: string | null): string {
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function getDaysLeft(raw?: string | null): number | null {
  if (!raw) return null;
  const ms = new Date(raw).getTime();
  if (Number.isNaN(ms)) return null;
  return Math.ceil((ms - Date.now()) / (24 * 60 * 60 * 1000));
}
