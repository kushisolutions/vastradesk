export type AppPlanTier = 'TRIAL' | 'STARTER' | 'GROWTH' | 'PRO';

export interface PlanTierVisual {
  tier: AppPlanTier;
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

const PLAN_TIER_VISUALS: Record<AppPlanTier, PlanTierVisual> = {
  STARTER: {
    tier: 'STARTER',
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
    emoji: '🥇',
    metalName: 'Gold',
    title: 'Pro / High-Volume Plan (Gold)',
    cardClass:
      'bg-gradient-to-br from-[#FEF9C3] via-[#FEF08A]/80 to-[#FDE047]/60 border-[#EAB308] hover:border-[#CA8A04]',
    cardSelectedClass:
      'bg-gradient-to-br from-[#FEF08A] to-[#FDE047]/85 border-[#CA8A04] ring-2 ring-[#EAB308]/45 shadow-md',
    badgeClass: 'bg-[#FDE047] text-[#713F12] border border-[#CA8A04]',
    priceClass: 'text-[#A16207]',
    buttonClass: 'bg-[#CA8A04] hover:bg-[#A16207] text-white',
    bannerClass: 'bg-[#FEF9C3] border-[#EAB308]',
  },
  TRIAL: {
    tier: 'TRIAL',
    emoji: '',
    metalName: 'Trial',
    title: 'Free Trial',
    cardClass: 'bg-[#F8FAFC] border-slate-200 hover:border-slate-300',
    cardSelectedClass: 'bg-indigo-50/70 border-[#4F46E5] ring-2 ring-[#4F46E5]/20',
    badgeClass: 'bg-indigo-100 text-[#4338CA] border border-indigo-200',
    priceClass: 'text-[#4F46E5]',
    buttonClass: 'bg-[#4F46E5] hover:bg-[#4338CA] text-white',
    bannerClass: 'bg-[#F8FAFC] border-slate-200',
  },
};

export function normalizePlanTier(raw?: string | null): AppPlanTier {
  const upper = String(raw || '').trim().toUpperCase();
  if (upper === 'STARTER') return 'STARTER';
  if (upper === 'GROWTH') return 'GROWTH';
  if (upper === 'PRO') return 'PRO';
  return 'TRIAL';
}

export function getPlanTierVisual(raw?: string | null): PlanTierVisual {
  return PLAN_TIER_VISUALS[normalizePlanTier(raw)];
}
