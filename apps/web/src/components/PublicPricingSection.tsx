import React from 'react';
import { CheckCircle2 } from 'lucide-react';
import { PLAN_TIER_LIST, WA_ADDON_PACKS } from '../lib/waPlansConfig';
import { getPlanTierVisual } from '../lib/planTierTheme';

interface PublicPricingSectionProps {
  onSelectPlan?: (planTier: 'STARTER' | 'GROWTH' | 'PRO') => void;
}

const PLAN_FEATURES: Record<'STARTER' | 'GROWTH' | 'PRO', string[]> = {
  STARTER: [
    'Custom garment catalog & per-service shop rates',
    'Counter billing, digital receipts & UPI QR display',
    'Rack location tagging & order status workflow',
    'Up to 700 transactional WhatsApp updates / month',
    'Expanded monthly WhatsApp notification quota',
    'Owner + 1 counter staff login',
  ],
  GROWTH: [
    'Everything in Starter',
    'Garment condition photo attachments on orders',
    'Up to 2,000 transactional WhatsApp updates / month',
    'Expanded monthly WhatsApp notification quota',
    'Multiple counter staff logins (up to 5) & owner analytics reports',
  ],
  PRO: [
    'Everything in Growth',
    'Up to 3,000 transactional WhatsApp updates / month',
    'Expanded monthly WhatsApp notification quota',
    'Unlimited counter staff logins & dedicated support via support@vastradesk.co.in',
  ],
};

const PLAN_SUBTITLES: Record<'STARTER' | 'GROWTH' | 'PRO', string> = {
  STARTER: 'For neighborhood laundries and pressing counters starting digital billing.',
  GROWTH:
    'For busy dry cleaners needing garment condition photo proof, higher WhatsApp volume, and team analytics.',
  PRO: 'For high-volume garment care operators and multi-counter outlets.',
};

const PLAN_BADGES: Record<'STARTER' | 'GROWTH' | 'PRO', string> = {
  STARTER: 'Single Counter',
  GROWTH: 'Most Popular',
  PRO: 'Multi-Counter',
};

export const PublicPricingSection: React.FC<PublicPricingSectionProps> = ({
  onSelectPlan,
}) => {
  return (
    <section id="pricing" className="py-12 px-4 sm:px-6 max-w-6xl mx-auto space-y-8">
      <div className="space-y-2">
        <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
          Simple, Transparent Plans for Your Store
        </h2>
        <p className="text-sm text-slate-600 max-w-3xl">
          Vastra Desk provides B2B store management software. Physical garment cleaning, pressing, and retail order pricing are set directly by each store.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
        {PLAN_TIER_LIST.map((plan) => {
          const tv = getPlanTierVisual(plan.tier);
          const bullets = PLAN_FEATURES[plan.tier];

          return (
            <div
              key={plan.tier}
              className={`rounded-3xl border p-6 flex flex-col justify-between shadow-xs ${tv.cardClass}`}
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-base">{tv.emoji}</span>
                    <h3 className="text-base font-extrabold text-slate-900">
                      {plan.tier === 'PRO' ? 'Pro / High-Volume' : plan.name}
                    </h3>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                      plan.popular
                        ? 'bg-slate-900 text-white'
                        : 'bg-amber-100/90 text-amber-900'
                    }`}
                  >
                    {PLAN_BADGES[plan.tier]}
                  </span>
                </div>

                <div className="flex items-baseline gap-1.5">
                  <span className={`text-3xl font-extrabold tabular-nums ${tv.priceClass}`}>
                    ₹{plan.monthlyPrice.toLocaleString('en-IN')}
                  </span>
                  <span className="text-xs font-medium text-slate-500">
                    /month (excl. taxes)
                  </span>
                </div>

                <p className="text-xs text-slate-600 leading-relaxed min-h-[2.5rem]">
                  {PLAN_SUBTITLES[plan.tier]}
                </p>

                <div className="border-t border-slate-200/80 pt-4 space-y-2.5">
                  {bullets.map((line) => (
                    <div key={line} className="flex items-start gap-2.5 text-xs text-slate-700">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{line}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-6">
                <button
                  type="button"
                  onClick={() => onSelectPlan?.(plan.tier)}
                  className={`w-full py-3 px-4 rounded-xl text-xs font-bold transition ${tv.buttonClass}`}
                >
                  {plan.tier === 'PRO' ? 'Select Pro / High-Volume' : `Select ${plan.name}`}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Option B WhatsApp Add-On Packs */}
      <div className="rounded-2xl bg-slate-50 border border-slate-200/90 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-sm font-extrabold text-slate-900">
            Need Extra WhatsApp Notifications? Add-On Packs for All Plans
          </h3>
          <p className="text-xs text-slate-600">
            Top up anytime without changing your base plan:
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2.5 sm:gap-3 shrink-0">
          {WA_ADDON_PACKS.map((pack) => (
            <div
              key={pack.code}
              className="rounded-xl bg-white border border-slate-200 px-3.5 py-2.5 text-center shadow-2xs"
            >
              <p className="text-xs font-extrabold text-indigo-700">
                ₹{pack.priceRupees}
              </p>
              <p className="text-xs font-bold text-slate-900 tabular-nums mt-0.5">
                {pack.messages.toLocaleString('en-IN')} msgs
              </p>
            </div>
          ))}
        </div>
      </div>

      <p className="text-xs text-slate-500">
        Need a guided trial or help importing a custom rate card? Reach us at{' '}
        <a
          href="mailto:support@vastradesk.co.in"
          className="text-indigo-600 font-semibold hover:underline"
        >
          support@vastradesk.co.in
        </a>
        .
      </p>
    </section>
  );
};