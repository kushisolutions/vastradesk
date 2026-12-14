export type PaidPlanTier = 'STARTER' | 'GROWTH' | 'PRO';
export type BillingCycle = 'MONTHLY' | 'ANNUAL';
export type WaAddonPackCode = 'PACK_100' | 'PACK_200' | 'PACK_300';

export interface PlanTierConfig {
  tier: PaidPlanTier;
  name: string;
  monthlyPrice: number;
  annualPrice: number;
  waQuotaMonthly: number;
  maxStaffCount: number;
  staffLimitLabel: string;
  popular?: boolean;
}

export interface WaAddonPackConfig {
  code: WaAddonPackCode;
  label: string;
  priceRupees: number;
  amountPaise: number;
  messages: number;
}

export const PLAN_TIERS_CONFIG: Record<PaidPlanTier, PlanTierConfig> = {
  STARTER: {
    tier: 'STARTER',
    name: 'Starter',
    monthlyPrice: 999,
    annualPrice: 9990,
    waQuotaMonthly: 700,
    maxStaffCount: 1,
    staffLimitLabel: '1 Staff',
  },
  GROWTH: {
    tier: 'GROWTH',
    name: 'Growth',
    monthlyPrice: 1499,
    annualPrice: 14990,
    waQuotaMonthly: 2000,
    maxStaffCount: 5,
    staffLimitLabel: 'Up to 5 Staff',
    popular: true,
  },
  PRO: {
    tier: 'PRO',
    name: 'Pro',
    monthlyPrice: 2499,
    annualPrice: 24990,
    waQuotaMonthly: 3000,
    maxStaffCount: 999,
    staffLimitLabel: 'Unlimited Staff',
  },
};

export const PLAN_TIER_LIST: PlanTierConfig[] = [
  PLAN_TIERS_CONFIG.STARTER,
  PLAN_TIERS_CONFIG.GROWTH,
  PLAN_TIERS_CONFIG.PRO,
];

// Option B WhatsApp Add-On Packs
export const WA_ADDON_PACKS: WaAddonPackConfig[] = [
  {
    code: 'PACK_100',
    label: '₹100 Pack',
    priceRupees: 100,
    amountPaise: 10000,
    messages: 300,
  },
  {
    code: 'PACK_200',
    label: '₹200 Pack',
    priceRupees: 200,
    amountPaise: 20000,
    messages: 650,
  },
  {
    code: 'PACK_300',
    label: '₹300 Pack',
    priceRupees: 300,
    amountPaise: 30000,
    messages: 1050,
  },
];

export const WA_ADDON_PACK_MAP: Record<string, WaAddonPackConfig> = {
  PACK_100: WA_ADDON_PACKS[0],
  PACK_200: WA_ADDON_PACKS[1],
  PACK_300: WA_ADDON_PACKS[2],
};

export function getQuotaForTier(tier?: string | null): number {
  const normalized = String(tier || '').trim().toUpperCase();
  if (normalized === 'STARTER') return PLAN_TIERS_CONFIG.STARTER.waQuotaMonthly;
  if (normalized === 'GROWTH') return PLAN_TIERS_CONFIG.GROWTH.waQuotaMonthly;
  if (normalized === 'PRO') return PLAN_TIERS_CONFIG.PRO.waQuotaMonthly;
  return 700;
}