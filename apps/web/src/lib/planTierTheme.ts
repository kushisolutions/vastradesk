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
      'bg-gradient-to-br from-[#FFF9F4] to-[#FDF1E6] border-[#D99B66] hover:border-[#B45309]',
    cardSelectedClass:
      'bg-gradient-to-br from-[#FFF7EE] to-[#FAE5D0] border-[#B45309] ring-2 ring-[#B45309]/25 shadow-sm',
    badgeClass: 'bg-[#F4DFCC] text-[#7C2D12] border border-[#D99B66]',
    priceClass: 'text-[#9A3412]',
    buttonClass: 'bg-[#9A3412] hover:bg-[#7C2D12] text-white',
    bannerClass: 'bg-[#FFF7EE] border-[#D99B66]',
  },
  GROWTH: {
    tier: 'GROWTH',
    emoji: '🥈',
    metalName: 'Silver',
    title: 'Growth Plan (Silver)',
    cardClass:
      'bg-gradient-to-br from-[#F8FAFC] to-[#EAEFF5] border-[#94A3B8] hover:border-[#475569]',
    cardSelectedClass:
      'bg-gradient-to-br from-[#F1F5F9] to-[#E2E8F0] border-[#475569] ring-2 ring-[#475569]/25 shadow-md',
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
      'bg-gradient-to-br from-[#FFFDF2] to-[#FEF3C7] border-[#EAB308] hover:border-[#B45309]',
    cardSelectedClass:
      'bg-gradient-to-br from-[#FEFCE8] to-[#FDE68A]/70 border-[#CA8A04] ring-2 ring-[#CA8A04]/30 shadow-md',
    badgeClass: 'bg-[#FEF08A] text-[#854D0E] border border-[#EAB308]',
    priceClass: 'text-[#A16207]',
    buttonClass: 'bg-[#B45309] hover:bg-[#92400E] text-white',
    bannerClass: 'bg-[#FEFCE8] border-[#EAB308]',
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
