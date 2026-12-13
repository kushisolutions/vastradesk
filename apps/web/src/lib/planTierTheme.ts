export type AppPlanTier = 'TRIAL' | 'STARTER' | 'GROWTH' | 'PRO';
export type AppAccessState = 'ACTIVE' | 'EXPIRED' | 'SUSPENDED';

export interface PlanTierVisual {
  tier: AppPlanTier;
  label: string;
  shortLabel: string;
  emoji: string;
  metalName: string;
  title: string;
  cardClass: string;
  cardSelectedClass: string;
  badgeClass: string;
  priceClass: string;
  buttonClass: string;
  bannerClass: string;
}

export interface StorePlanSummary {
  tier: AppPlanTier;
  visual: PlanTierVisual;
  accessState: AppAccessState;
  stateLabel: 'Active' | 'Expired' | 'Suspended';
  stateBadgeClass: string;
  isTrial: boolean;
  isLocked: boolean;
  endsAt: string | null;
  waQuota: number;
  maxStaff: number;
}

const PLAN_TIER_VISUALS: Record<AppPlanTier, PlanTierVisual> = {
  TRIAL: {
    tier: 'TRIAL',
    label: 'Free Trial',
    shortLabel: 'FREE TRIAL',
    emoji: '🎁',
    metalName: 'Trial',
    title: '30-Day Free Trial',
    cardClass: 'bg-[#F8FAFC] border-slate-200 hover:border-indigo-300',
    cardSelectedClass: 'bg-indigo-50/70 border-[#4F46E5] ring-2 ring-[#4F46E5]/20',
    badgeClass: 'bg-indigo-100 text-[#4338CA] border border-indigo-200',
    priceClass: 'text-[#4F46E5]',
    buttonClass: 'bg-[#4F46E5] hover:bg-[#4338CA] text-white',
    bannerClass: 'bg-[#F8FAFC] border-slate-200',
  },
  STARTER: {
    tier: 'STARTER',
    label: 'Starter',
    shortLabel: 'STARTER',
    emoji: '🥉',
    metalName: 'Bronze',
    title: 'Starter Plan (Bronze)',
    cardClass:
      'bg-gradient-to-br from-[#FAF6F4] to-[#F2E7E1] border-[#C9A896] hover:border-[#8C4A27]',
    cardSelectedClass:
      'bg-gradient-to-br from-[#F7EFEA] to-[#EAD7CC] border-[#8C4A27] ring-2 ring-[#8C4A27]/25 shadow-sm',
    badgeClass: 'bg-[#EAD9CF] text-[#6E351A] border border-[#C9A896]',
    priceClass: 'text-[#7C3E21]',
    buttonClass: 'bg-[#8C4A27] hover:bg-[#6E351A] text-white',
    bannerClass: 'bg-[#FAF6F4] border-[#C9A896]',
  },
  GROWTH: {
    tier: 'GROWTH',
    label: 'Growth',
    shortLabel: 'GROWTH',
    emoji: '🥈',
    metalName: 'Silver',
    title: 'Growth Plan (Silver)',
    cardClass:
      'bg-gradient-to-br from-[#F8FAFC] to-[#E6ECF3] border-[#94A3B8] hover:border-[#475569]',
    cardSelectedClass:
      'bg-gradient-to-br from-[#F1F5F9] to-[#DCE4EE] border-[#475569] ring-2 ring-[#475569]/25 shadow-md',
    badgeClass: 'bg-[#E2E8F0] text-[#1E293B] border border-[#94A3B8]',
    priceClass: 'text-[#334155]',
    buttonClass: 'bg-[#334155] hover:bg-[#1E293B] text-white',
    bannerClass: 'bg-[#F1F5F9] border-[#94A3B8]',
  },
  PRO: {
    tier: 'PRO',
    label: 'Pro',
    shortLabel: 'PRO',
    emoji: '🥇',
    metalName: 'Gold',
    title: 'Pro / High-Volume Plan (Gold)',
    cardClass:
      'bg-gradient-to-br from-[#FFFDF5] via-[#FCF3D1] to-[#F3DF9A] border-[#D4AF37] hover:border-[#B45309]',
    cardSelectedClass:
      'bg-gradient-to-br from-[#FCF3D1] via-[#F5E19C] to-[#E9CB70] border-[#B45309] ring-2 ring-[#D4AF37]/35 shadow-sm',
    badgeClass: 'bg-[#F6E3A6] text-[#78350F] border border-[#D4AF37]',
    priceClass: 'text-[#92400E]',
    buttonClass: 'bg-[#B45309] hover:bg-[#92400E] text-white',
    bannerClass: 'bg-gradient-to-r from-[#FFFDF5] to-[#F8E9B5] border-[#D4AF37]',
  },
};

export function normalizePlanTier(
  rawTier?: string | null,
  legacyStatus?: string | null,
): AppPlanTier {
  const statusUpper = String(legacyStatus || '').trim().toUpperCase();
  const upper = String(rawTier || '').trim().toUpperCase();
  if (statusUpper === 'TRIALING' || upper === 'TRIAL' || !upper) return 'TRIAL';
  if (upper === 'STARTER') return 'STARTER';
  if (upper === 'GROWTH') return 'GROWTH';
  if (upper === 'PRO') return 'PRO';
  return 'TRIAL';
}

export function getPlanTierVisual(
  rawTier?: string | null,
  legacyStatus?: string | null,
): PlanTierVisual {
  return PLAN_TIER_VISUALS[normalizePlanTier(rawTier, legacyStatus)];
}

export function getStorePlanSummary(record: any): StorePlanSummary {
  const tier = normalizePlanTier(record?.planTier, record?.subscriptionStatus);
  const visual = PLAN_TIER_VISUALS[tier];
  const isTrial = tier === 'TRIAL';

  const endsAt: string | null = isTrial
    ? record?.trialEndsAt || null
    : record?.currentPeriodEnd || null;
  const endMs = endsAt ? new Date(endsAt).getTime() : NaN;
  const rawStatus = String(record?.subscriptionStatus || '').trim().toUpperCase();

  let accessState: AppAccessState = 'ACTIVE';
  if (rawStatus === 'SUSPENDED' || rawStatus === 'HALTED' || rawStatus === 'CANCELLED') {
    accessState = 'SUSPENDED';
  } else if (
    rawStatus === 'EXPIRED' ||
    (!Number.isNaN(endMs) && Date.now() > endMs)
  ) {
    accessState = 'EXPIRED';
  }

  const defaultQuota =
    tier === 'TRIAL' ? 150 : tier === 'STARTER' ? 800 : tier === 'GROWTH' ? 2500 : 6000;
  const defaultStaff = tier === 'PRO' ? 999 : tier === 'GROWTH' ? 5 : 1;

  return {
    tier,
    visual,
    accessState,
    stateLabel:
      accessState === 'ACTIVE'
        ? 'Active'
        : accessState === 'EXPIRED'
          ? 'Expired'
          : 'Suspended',
    stateBadgeClass:
      accessState === 'ACTIVE'
        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800'
        : accessState === 'EXPIRED'
          ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200/80 dark:border-rose-800'
          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700',
    isTrial,
    isLocked: accessState !== 'ACTIVE',
    endsAt,
    waQuota: Number(record?.waQuotaMonthly ?? defaultQuota),
    maxStaff: Number(record?.maxStaffCount ?? defaultStaff),
  };
}