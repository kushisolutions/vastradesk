import React, { useEffect, useState } from 'react';
import {
  X,
  Loader2,
  CreditCard,
  AlertTriangle,
  LogOut,
  MessageSquarePlus,
  Check,
  Lock,
} from 'lucide-react';
import { apiFetch } from '../lib/apiClient';
import { toast } from './Toast';
import { getPlanTierVisual, getStorePlanSummary } from '../lib/planTierTheme';
import {
  PLAN_TIER_LIST,
  WA_ADDON_PACKS,
  WaAddonPackCode,
  getQuotaForTier,
} from '../lib/waPlansConfig';

export interface SubscriptionModalProps {
  open: boolean;
  onClose: () => void;
  user: any;
  tenant: any;
  expiredNotice?: boolean;
  mandatory?: boolean;
  onLogout?: () => void;
  onSubscriptionUpdated?: (nextTenant: any) => void;
}

const TIER_RANK: Record<string, number> = {
  TRIAL: 0,
  STARTER: 1,
  GROWTH: 2,
  PRO: 3,
};

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

const METAL_CARD_THEME: Record<
  'STARTER' | 'GROWTH' | 'PRO',
  {
    surface: string;
    selectedRing: string;
    checkBg: string;
    priceColor: string;
  }
> = {
  // Bronze
  STARTER: {
    surface:
      'bg-gradient-to-b from-[#FDF6EE] via-[#FAF0E4] to-[#F5E4D0] border-[#D6A87C]',
    selectedRing: 'ring-2 ring-[#A96832]/45 border-[#9C5A25] shadow-md',
    checkBg: 'bg-[#9C5A25] text-white',
    priceColor: 'text-[#8C4D1B]',
  },
  // Silver
  GROWTH: {
    surface:
      'bg-gradient-to-b from-[#F8FAFC] via-[#EEF2F6] to-[#E2E8F0] border-[#B8C4D0]',
    selectedRing: 'ring-2 ring-[#475569]/40 border-[#334155] shadow-md',
    checkBg: 'bg-[#334155] text-white',
    priceColor: 'text-[#1E293B]',
  },
  // Gold
  PRO: {
    surface:
      'bg-gradient-to-b from-[#FFFDF2] via-[#FEF6D3] to-[#FBEAA8] border-[#DFB948]',
    selectedRing: 'ring-2 ring-[#B4820C]/45 border-[#A67505] shadow-md',
    checkBg: 'bg-[#A67505] text-white',
    priceColor: 'text-[#8F6302]',
  },
};

export const SubscriptionModal: React.FC<SubscriptionModalProps> = ({
  open,
  onClose,
  user,
  tenant,
  expiredNotice = false,
  mandatory = false,
  onLogout,
  onSubscriptionUpdated,
}) => {
  const [planActionEnabled, setPlanActionEnabled] = useState<boolean>(true);
  const [selectedPlanTier, setSelectedPlanTier] = useState<'STARTER' | 'GROWTH' | 'PRO'>(
    (['STARTER', 'GROWTH', 'PRO'].includes(String(tenant?.planTier || '').toUpperCase())
      ? String(tenant.planTier).toUpperCase()
      : 'GROWTH') as 'STARTER' | 'GROWTH' | 'PRO',
  );
  const [selectedCycle, setSelectedCycle] = useState<'MONTHLY' | 'ANNUAL'>(
    String(tenant?.billingCycle || '').toUpperCase() === 'ANNUAL' ? 'ANNUAL' : 'MONTHLY',
  );
  const [selectedPackCode, setSelectedPackCode] = useState<WaAddonPackCode | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const role = String(user?.role || 'OWNER').toUpperCase();
  const isStoreOwner = role === 'OWNER' || role === 'SUPER_ADMIN';

  const planSummary = getStorePlanSummary(tenant);
  const currentTier = planSummary.tier;
  const isTrialAccount = planSummary.isTrial;
  const planVisual = planSummary.visual;

  const currentCycle: 'MONTHLY' | 'ANNUAL' =
    String(tenant?.billingCycle || '').toUpperCase() === 'ANNUAL' ? 'ANNUAL' : 'MONTHLY';
  const activeExpiry = planSummary.endsAt;
  const expiryMs = activeExpiry ? new Date(activeExpiry).getTime() : NaN;
  const remainingMs = !Number.isNaN(expiryMs) ? expiryMs - Date.now() : Infinity;

  const isPeriodExpired = expiredNotice || mandatory || planSummary.accessState === 'EXPIRED';
  const isActivePaidSubscription =
    !isTrialAccount && !isPeriodExpired && planSummary.accessState === 'ACTIVE';
  const isWithin7DayRenewalWindow =
    isActivePaidSubscription && remainingMs <= SEVEN_DAYS_MS;

  const canBuyWaAddon = isActivePaidSubscription;
  const showLogoutButton = Boolean(
    onLogout && (!isActivePaidSubscription || mandatory || isPeriodExpired),
  );

  const formattedExpiry =
    activeExpiry && !Number.isNaN(expiryMs)
      ? new Date(activeExpiry).toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        })
      : null;

  const isPlanSelectableForCycle = (
    tier: 'STARTER' | 'GROWTH' | 'PRO',
    cycle: 'MONTHLY' | 'ANNUAL',
  ) => {
    if (!isActivePaidSubscription) return true;

    const targetRank = TIER_RANK[tier] || 0;
    const currentRank = TIER_RANK[currentTier] || 0;

    if (targetRank > currentRank) return true;

    if (targetRank === currentRank) {
      if (currentCycle === 'MONTHLY' && cycle === 'ANNUAL') return true;
      if (currentCycle === cycle && isWithin7DayRenewalWindow) return true;
    }

    return false;
  };

  const isPlanSelectable = (tier: 'STARTER' | 'GROWTH' | 'PRO') =>
    isPlanSelectableForCycle(tier, selectedCycle);

  const hasAnyActionablePlan = PLAN_TIER_LIST.some((opt) => isPlanSelectable(opt.tier));

  useEffect(() => {
    if (!open) return;
    setErrorMessage(null);
    setSelectedPackCode(null);

    const initCycle: 'MONTHLY' | 'ANNUAL' =
      String(tenant?.billingCycle || '').toUpperCase() === 'ANNUAL' ? 'ANNUAL' : 'MONTHLY';
    setSelectedCycle(initCycle);

    const summary = getStorePlanSummary(tenant);
    const effectiveTier = summary.tier;
    const initialTier: 'STARTER' | 'GROWTH' | 'PRO' = ['STARTER', 'GROWTH', 'PRO'].includes(
      effectiveTier,
    )
      ? (effectiveTier as 'STARTER' | 'GROWTH' | 'PRO')
      : 'GROWTH';

    const tierRankVal = TIER_RANK[effectiveTier] || 0;
    const expRaw = summary.endsAt;
    const expTime = expRaw ? new Date(expRaw).getTime() : NaN;
    const remTime = !Number.isNaN(expTime) ? expTime - Date.now() : Infinity;
    const paidActive = !summary.isTrial && !mandatory && summary.accessState === 'ACTIVE';

    if (paidActive) {
      const within7Days = remTime <= SEVEN_DAYS_MS;
      const candidatePlan: 'STARTER' | 'GROWTH' | 'PRO' = within7Days
        ? initialTier
        : PLAN_TIER_LIST.find((opt) => (TIER_RANK[opt.tier] || 0) > tierRankVal)?.tier ||
          initialTier;

      setSelectedPlanTier(candidatePlan);
      const canDoCandidate =
        isPlanSelectableForCycle(candidatePlan, initCycle) &&
        PLAN_TIER_LIST.some((opt) => isPlanSelectableForCycle(opt.tier, initCycle));
      setPlanActionEnabled(canDoCandidate);
    } else {
      setSelectedPlanTier(initialTier);
      setPlanActionEnabled(true);
    }
  }, [open, tenant, mandatory]);

  useEffect(() => {
    if (!canBuyWaAddon && selectedPackCode) {
      setSelectedPackCode(null);
    }
  }, [canBuyWaAddon, selectedPackCode]);

  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    const prevBodyOverscroll = body.style.overscrollBehavior;

    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    body.style.overscrollBehavior = 'none';

    return () => {
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      body.style.overscrollBehavior = prevBodyOverscroll;
    };
  }, [open]);

  if (!open || !isStoreOwner) return null;

  const effectiveQuota = Math.max(
    0,
    Number(tenant?.waQuotaMonthly ?? getQuotaForTier(tenant?.planTier)),
  );
  const waUsed = Math.max(0, Number(tenant?.waUsedCurrent ?? 0));
  const waAddonRemaining = Math.max(0, Number(tenant?.waAddonRemaining ?? 0));
  const totalQuota = effectiveQuota + waAddonRemaining;
  const remainingTotal = Math.max(0, totalQuota - waUsed);

  const selectedPlanObj =
    PLAN_TIER_LIST.find((p) => p.tier === selectedPlanTier) || PLAN_TIER_LIST[1];
  const selectedPlanLabel = selectedPlanObj.name;
  const selectedPack =
    canBuyWaAddon && selectedPackCode
      ? WA_ADDON_PACKS.find((p) => p.code === selectedPackCode) || null
      : null;

  const isSelectedPlanValid = planActionEnabled && isPlanSelectable(selectedPlanTier);
  const planAmount = isSelectedPlanValid
    ? selectedCycle === 'ANNUAL'
      ? selectedPlanObj.annualPrice
      : selectedPlanObj.monthlyPrice
    : 0;
  const addonAmount = selectedPack ? selectedPack.priceRupees : 0;
  const addonMessages = selectedPack ? selectedPack.messages : 0;
  const totalPayableAmount = planAmount + addonAmount;
  const canProceed = totalPayableAmount > 0;

  const isSameTierCycleUpgrade =
    isSelectedPlanValid &&
    isActivePaidSubscription &&
    selectedPlanTier === currentTier &&
    currentCycle === 'MONTHLY' &&
    selectedCycle === 'ANNUAL';

  const isSameTierEarlyRenewal =
    isSelectedPlanValid &&
    isActivePaidSubscription &&
    selectedPlanTier === currentTier &&
    currentCycle === selectedCycle &&
    isWithin7DayRenewalWindow;

  const requestClose = () => {
    if (!mandatory) {
      onClose();
    }
  };

  const handleSelectPlanCard = (tier: 'STARTER' | 'GROWTH' | 'PRO') => {
    if (!isPlanSelectable(tier)) return;
    if (planActionEnabled && selectedPlanTier === tier && !mandatory && !isPeriodExpired) {
      setPlanActionEnabled(false);
      return;
    }
    setPlanActionEnabled(true);
    setSelectedPlanTier(tier);
  };

  const handleCycleChange = (nextCycle: 'MONTHLY' | 'ANNUAL') => {
    setSelectedCycle(nextCycle);
    if (!isPlanSelectableForCycle(selectedPlanTier, nextCycle)) {
      const firstValid = PLAN_TIER_LIST.find((opt) =>
        isPlanSelectableForCycle(opt.tier, nextCycle),
      );
      if (firstValid) {
        setSelectedPlanTier(firstValid.tier);
        setPlanActionEnabled(true);
      } else {
        setPlanActionEnabled(false);
      }
    }
  };

  const handleToggleAddonPack = (code: WaAddonPackCode) => {
    if (!canBuyWaAddon) return;
    setSelectedPackCode((prev) => (prev === code ? null : code));
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canProceed || submitting) return;
    setSubmitting(true);
    setErrorMessage(null);

    try {
      const RazorpayCtor = (window as any).Razorpay;
      if (typeof RazorpayCtor !== 'function') {
        throw new Error(
          'Razorpay Checkout script did not load. Ensure https://checkout.razorpay.com/v1/checkout.js is included.',
        );
      }

      const isAddonOnly = !isSelectedPlanValid && Boolean(selectedPack);

      if (isAddonOnly && selectedPack) {
        const orderRes = await apiFetch('/api/v1/billing/topup/create-order', {
          method: 'POST',
          body: JSON.stringify({ packCode: selectedPack.code }),
        });

        const key =
          (import.meta as any).env?.VITE_RAZORPAY_KEY_ID ||
          orderRes?.key_id ||
          '';
        if (!key) {
          throw new Error('Missing VITE_RAZORPAY_KEY_ID in frontend environment.');
        }

        const rzp = new RazorpayCtor({
          key,
          amount: orderRes.amount ?? selectedPack.priceRupees * 100,
          currency: orderRes.currency || 'INR',
          name: 'VastraDesk',
          description: `WhatsApp Top-Up (+${selectedPack.messages} msgs)`,
          order_id: orderRes.order_id,
          prefill: {
            name: user?.name || '',
            contact: user?.phone || '',
          },
          theme: { color: '#4F46E5' },
          handler: async (response: {
            razorpay_payment_id: string;
            razorpay_order_id: string;
            razorpay_signature: string;
          }) => {
            try {
              const verifyRes = await apiFetch('/api/v1/billing/topup/verify-payment', {
                method: 'POST',
                body: JSON.stringify({
                  razorpay_order_id: response.razorpay_order_id,
                  razorpay_payment_id: response.razorpay_payment_id,
                  razorpay_signature: response.razorpay_signature,
                  packCode: selectedPack.code,
                }),
              });

              const refreshedTenant = verifyRes?.tenant
                ? { ...tenant, ...verifyRes.tenant }
                : {
                    ...tenant,
                    waAddonRemaining: waAddonRemaining + selectedPack.messages,
                  };

              onSubscriptionUpdated?.(refreshedTenant);
              toast.success(
                'WhatsApp Quota Added',
                `+${selectedPack.messages.toLocaleString('en-IN')} WhatsApp messages added to your store.`,
              );
              setSubmitting(false);
              setSelectedPackCode(null);
              onClose();
            } catch (err: any) {
              const msg = err?.message || 'Top-up verification failed.';
              setErrorMessage(msg);
              toast.error('Top-Up Failed', msg);
              setSubmitting(false);
            }
          },
          modal: {
            ondismiss: () => {
              setSubmitting(false);
              setErrorMessage('Payment was cancelled before completion.');
            },
          },
        });

        rzp.on('payment.failed', (failedEvent: any) => {
          setSubmitting(false);
          const msg =
            failedEvent?.error?.description ||
            failedEvent?.error?.reason ||
            'Razorpay payment failed. Please try again.';
          setErrorMessage(msg);
          toast.error('Payment Failed', msg);
        });

        rzp.open();
        return;
      }

      const orderRes = await apiFetch('/api/v1/billing/create-order', {
        method: 'POST',
        body: JSON.stringify({
          planTier: selectedPlanTier,
          billingCycle: selectedCycle,
          ...(selectedPack ? { addonPackCode: selectedPack.code } : {}),
        }),
      });

      const key =
        (import.meta as any).env?.VITE_RAZORPAY_KEY_ID ||
        orderRes?.key_id ||
        '';
      if (!key) {
        throw new Error('Missing VITE_RAZORPAY_KEY_ID in frontend environment.');
      }

      const descriptionParts = [
        `${selectedPlanTier} (${selectedCycle === 'ANNUAL' ? 'Annual' : 'Monthly'})`,
        ...(selectedPack ? [`+${selectedPack.messages} WA msgs`] : []),
      ];

      const rzp = new RazorpayCtor({
        key,
        amount: orderRes.amount ?? totalPayableAmount * 100,
        currency: orderRes.currency || 'INR',
        name: 'VastraDesk',
        description: descriptionParts.join(' + '),
        order_id: orderRes.order_id,
        prefill: {
          name: user?.name || '',
          contact: user?.phone || '',
        },
        theme: { color: '#4F46E5' },
        handler: async (response: {
          razorpay_payment_id: string;
          razorpay_order_id: string;
          razorpay_signature: string;
        }) => {
          try {
            const verifyRes = await apiFetch('/api/v1/billing/verify-payment', {
              method: 'POST',
              body: JSON.stringify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
                planTier: selectedPlanTier,
                billingCycle: selectedCycle,
                ...(selectedPack ? { addonPackCode: selectedPack.code } : {}),
              }),
            });

            const fallbackPeriodEnd = new Date(
              Date.now() + (selectedCycle === 'ANNUAL' ? 365 : 30) * 24 * 60 * 60 * 1000,
            ).toISOString();

            const refreshedTenant = verifyRes?.tenant
              ? { ...tenant, ...verifyRes.tenant }
              : {
                  ...tenant,
                  planTier: selectedPlanTier,
                  billingCycle: selectedCycle,
                  waQuotaMonthly: getQuotaForTier(selectedPlanTier),
                  waAddonRemaining: waAddonRemaining + addonMessages,
                  subscriptionStatus: 'ACTIVE',
                  currentPeriodEnd: fallbackPeriodEnd,
                };

            onSubscriptionUpdated?.(refreshedTenant);
            toast.success(
              'Subscription Active',
              addonMessages > 0
                ? `${selectedPlanTier} active + ${addonMessages.toLocaleString('en-IN')} WhatsApp messages added.`
                : `Plan updated to ${selectedPlanTier} (${selectedCycle.toLowerCase()}).`,
            );
            setSubmitting(false);
            setSelectedPackCode(null);
            onClose();
          } catch (err: any) {
            const msg = err?.message || 'Payment verification failed.';
            setErrorMessage(msg);
            toast.error('Verification Failed', msg);
            setSubmitting(false);
          }
        },
        modal: {
          ondismiss: () => {
            setSubmitting(false);
            setErrorMessage('Payment was cancelled before completion.');
            toast.error('Payment Cancelled', 'Checkout window closed.');
          },
        },
      });

      rzp.on('payment.failed', (failedEvent: any) => {
        setSubmitting(false);
        const msg =
          failedEvent?.error?.description ||
          failedEvent?.error?.reason ||
          'Razorpay payment failed. Please try again.';
        setErrorMessage(msg);
        toast.error('Payment Failed', msg);
      });

      rzp.open();
    } catch (err: any) {
      const msg = err?.message || 'Could not initiate payment.';
      setErrorMessage(msg);
      toast.error('Billing Error', msg);
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-2xs flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-hidden overscroll-contain"
    >
      <div className="bg-white text-slate-900 border border-slate-200 rounded-t-3xl sm:rounded-3xl max-w-2xl w-full max-h-[92dvh] overflow-hidden overscroll-contain shadow-2xl flex flex-col">
        {/* Title Header */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-100 flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">
              Subscription &amp; Plan
            </h2>
            <p className="text-xs text-slate-500">
              {user?.name || 'User'} · {role}
              {tenant?.storeCode ? ` · ${tenant.storeCode}` : ''}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {showLogoutButton && (
              <button
                type="button"
                onClick={onLogout}
                disabled={submitting}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50/70 hover:bg-rose-100/80 text-rose-600 text-xs font-semibold transition disabled:opacity-50 shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Log Out</span>
              </button>
            )}
            {!mandatory && (
              <button
                type="button"
                onClick={requestClose}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 overflow-y-auto overscroll-contain space-y-4 bg-white flex-1">
          {(expiredNotice || mandatory) && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>
                Your plan or trial period has ended. Renew or upgrade below to continue store operations.
              </span>
            </div>
          )}

          {errorMessage && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
              {errorMessage}
            </div>
          )}

          <form
            id="billing-checkout-form"
            onSubmit={handleCheckoutSubmit}
            className="space-y-4"
          >
            {/* Current Active Plan Banner */}
            <div
              className={`p-4 rounded-2xl border flex flex-wrap items-center justify-between gap-3 text-xs ${planVisual.bannerClass}`}
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-slate-700">Current Plan:</span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full font-extrabold inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${planVisual.badgeClass}`}
                  >
                    {planVisual.emoji && <span>{planVisual.emoji}</span>}
                    <span>
                      {planVisual.shortLabel}
                      {!isTrialAccount
                        ? ` · ${currentCycle === 'ANNUAL' ? 'Annual' : 'Monthly'}`
                        : ''}
                    </span>
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 ${
                      isPeriodExpired
                        ? 'bg-rose-100 text-rose-800'
                        : isWithin7DayRenewalWindow
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {isPeriodExpired
                      ? 'EXPIRED'
                      : isWithin7DayRenewalWindow
                        ? 'RENEWAL DUE'
                        : planSummary.stateLabel.toUpperCase()}
                  </span>
                </div>
                <p className="text-slate-600 tabular-nums">
                  {formattedExpiry ? (
                    <>
                      {isPeriodExpired ? 'Plan expired on' : 'Plan valid until'}{' '}
                      <strong className="text-slate-900">{formattedExpiry}</strong> ·{' '}
                    </>
                  ) : null}
                  WhatsApp Quota:{' '}
                  <strong className="text-slate-900">
                    {waUsed.toLocaleString('en-IN')} / {totalQuota.toLocaleString('en-IN')}
                  </strong>{' '}
                  <span className="font-semibold text-emerald-700">
                    ({remainingTotal.toLocaleString('en-IN')} left)
                  </span>{' '}
                  <span className="text-slate-500">
                    · {effectiveQuota.toLocaleString('en-IN')}/mo
                    {waAddonRemaining > 0
                      ? ` + ${waAddonRemaining.toLocaleString('en-IN')} add-on`
                      : ''}{' '}
                    (base resets monthly)
                  </span>
                </p>
              </div>
            </div>

            {/* Billing Cycle Toggle Above Plan Cards */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-800">
                  {isActivePaidSubscription ? 'Upgrade or Extend Plan' : 'Choose a Plan'}
                </span>
                {!planActionEnabled && selectedPack && (
                  <button
                    type="button"
                    onClick={() => {
                      if (hasAnyActionablePlan) setPlanActionEnabled(true);
                    }}
                    className="text-[11px] font-semibold text-[#4F46E5] hover:underline whitespace-nowrap"
                  >
                    + Include plan
                  </button>
                )}
              </div>

              <div className="inline-flex items-center gap-2">
                <span className="text-[11px] font-semibold text-emerald-700 whitespace-nowrap">
                  Annual saves 2 months
                </span>
                <div className="inline-flex rounded-xl border border-slate-200 bg-[#F8FAFC] p-0.5 text-xs shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCycleChange('MONTHLY')}
                    className={`px-3 py-1 rounded-lg font-bold transition whitespace-nowrap ${
                      selectedCycle === 'MONTHLY'
                        ? 'bg-[#4F46E5] text-white shadow-2xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Monthly
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCycleChange('ANNUAL')}
                    className={`px-3 py-1 rounded-lg font-bold transition whitespace-nowrap ${
                      selectedCycle === 'ANNUAL'
                        ? 'bg-[#4F46E5] text-white shadow-2xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Annual
                  </button>
                </div>
              </div>
            </div>

            {/* Bronze / Silver / Gold Plan Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-stretch pt-1">
              {PLAN_TIER_LIST.map((opt) => {
                const selectable = isPlanSelectable(opt.tier);
                const chosen = planActionEnabled && selectedPlanTier === opt.tier && selectable;
                const isCurrentTierCard = currentTier === opt.tier;
                const canSwitchToAnnualHere =
                  isActivePaidSubscription &&
                  isCurrentTierCard &&
                  currentCycle === 'MONTHLY' &&
                  selectedCycle === 'ANNUAL';
                const canRenewEarlyHere =
                  isActivePaidSubscription &&
                  isCurrentTierCard &&
                  currentCycle === selectedCycle &&
                  isWithin7DayRenewalWindow;
                const isLowerOrCurrentLocked = isActivePaidSubscription && !selectable;

                const isAnnual = selectedCycle === 'ANNUAL';
                const amount = isAnnual ? opt.annualPrice : opt.monthlyPrice;
                const periodSuffix = isAnnual ? '/yr' : '/mo';

                const tv = getPlanTierVisual(opt.tier);
                const metal = METAL_CARD_THEME[opt.tier];

                return (
                  <button
                    key={opt.tier}
                    type="button"
                    disabled={!selectable}
                    onClick={() => handleSelectPlanCard(opt.tier)}
                    className={`relative text-left rounded-2xl border-2 transition overflow-hidden flex flex-col justify-between ${
                      metal.surface
                    } ${
                      !selectable
                        ? 'opacity-65 cursor-not-allowed'
                        : chosen
                          ? metal.selectedRing
                          : 'opacity-90 hover:opacity-100'
                    }`}
                  >
                    {opt.popular ? (
                      <div className="w-full py-1 px-2 bg-[#3F3F46] text-white text-[10px] font-bold tracking-wide text-center">
                        Most Popular
                      </div>
                    ) : null}

                    {chosen && (
                      <span
                        aria-hidden="true"
                        className={`w-5 h-5 rounded-full flex items-center justify-center shadow-xs ${
                          metal.checkBg
                        } ${
                          opt.popular ? 'top-7 right-2.5 absolute' : 'top-2.5 right-2.5 absolute'
                        }`}
                      >
                        <Check className="w-3 h-3 stroke-[3]" />
                      </span>
                    )}

                    <div
                      className={`p-4 flex-1 flex flex-col justify-between gap-2 ${
                        !opt.popular ? 'pt-6' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <p className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5 min-w-0">
                          <span className="shrink-0">{tv.emoji}</span>
                          <span className="truncate">{opt.name}</span>
                        </p>
                        {canSwitchToAnnualHere ? (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold whitespace-nowrap shrink-0">
                            Annual
                          </span>
                        ) : canRenewEarlyHere ? (
                          <span className="px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-bold whitespace-nowrap shrink-0">
                            Renew
                          </span>
                        ) : isCurrentTierCard ? (
                          <span className="px-2 py-0.5 rounded-full bg-slate-900/10 text-slate-700 text-[10px] font-bold whitespace-nowrap shrink-0">
                            Active
                          </span>
                        ) : isLowerOrCurrentLocked ? (
                          <span className="px-2 py-0.5 rounded-full bg-slate-900/10 text-slate-600 text-[10px] font-bold whitespace-nowrap shrink-0">
                            Included
                          </span>
                        ) : null}
                      </div>

                      <p className={`text-lg font-extrabold tabular-nums ${metal.priceColor}`}>
                        ₹{amount.toLocaleString('en-IN')}
                        <span className="text-[11px] font-medium text-slate-600">
                          {periodSuffix}
                        </span>
                      </p>

                      <p className="text-[11px] text-slate-600 tabular-nums">
                        {opt.waQuotaMonthly.toLocaleString('en-IN')} WA/mo · {opt.staffLimitLabel}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Independent WhatsApp Add-On Strip (Active Paid Plan Only) */}
            <div className="pt-3 border-t border-slate-100 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800 inline-flex items-center gap-1.5">
                  <MessageSquarePlus className="w-4 h-4 text-[#4F46E5]" />
                  <span>WhatsApp Quota Add-On</span>
                </span>
                {!canBuyWaAddon ? (
                  <span className="text-[11px] font-medium text-slate-400 inline-flex items-center gap-1">
                    <Lock className="w-3 h-3" />
                    <span>Available on active paid plans only (not during trial)</span>
                  </span>
                ) : selectedPack ? (
                  <button
                    type="button"
                    onClick={() => setSelectedPackCode(null)}
                    className="text-[11px] font-semibold text-slate-500 hover:text-slate-800"
                  >
                    Clear (+₹{selectedPack.priceRupees})
                  </button>
                ) : (
                  <span className="text-[11px] text-slate-400">
                    Add independently on your active plan or bundle with checkout
                  </span>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                {WA_ADDON_PACKS.map((pack) => {
                  const active = canBuyWaAddon && selectedPackCode === pack.code;
                  return (
                    <button
                      key={pack.code}
                      type="button"
                      disabled={!canBuyWaAddon}
                      onClick={() => handleToggleAddonPack(pack.code)}
                      className={`rounded-xl border px-3 py-2 text-left transition flex items-center justify-between gap-2 ${
                        !canBuyWaAddon
                          ? 'border-slate-200/70 bg-slate-50/80 text-slate-400 opacity-60 cursor-not-allowed'
                          : active
                            ? 'border-[#4F46E5] bg-indigo-50/60 text-slate-900'
                            : 'border-slate-200 bg-white hover:border-slate-300 text-slate-700'
                      }`}
                    >
                      <div>
                        <p className="text-xs font-extrabold tabular-nums">
                          +₹{pack.priceRupees}
                        </p>
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          +{pack.messages.toLocaleString('en-IN')} msgs
                        </p>
                      </div>
                      {active ? (
                        <span className="w-5 h-5 rounded-full bg-[#4F46E5] text-white flex items-center justify-center shrink-0">
                          <Check className="w-3 h-3 stroke-[3]" />
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 shrink-0">
                          {canBuyWaAddon ? 'Add' : 'Locked'}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Cumulative Payment Summary */}
            {canProceed && (
              <div className="rounded-2xl bg-slate-50 border border-slate-200/80 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="space-y-0.5">
                  <p className="font-semibold text-slate-700 tabular-nums">
                    {isSelectedPlanValid ? (
                      <>
                        {selectedPlanLabel} ({selectedCycle === 'ANNUAL' ? 'Annual' : 'Monthly'}):{' '}
                        <strong className="text-slate-900">
                          ₹{planAmount.toLocaleString('en-IN')}
                        </strong>
                      </>
                    ) : (
                      <span className="text-slate-600">WhatsApp Quota Top-Up Only</span>
                    )}
                    {selectedPack ? (
                      <>
                        {isSelectedPlanValid ? ' + ' : ''}WA Pack ({selectedPack.messages.toLocaleString('en-IN')} msgs):{' '}
                        <strong className="text-[#4F46E5]">
                          ₹{addonAmount.toLocaleString('en-IN')}
                        </strong>
                      </>
                    ) : null}
                  </p>
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    {isSelectedPlanValid
                      ? `Base quota: ${selectedPlanObj.waQuotaMonthly.toLocaleString('en-IN')} WA/mo`
                      : `Current quota: ${waUsed.toLocaleString('en-IN')} / ${totalQuota.toLocaleString('en-IN')}`}
                    {addonMessages > 0
                      ? ` + ${addonMessages.toLocaleString('en-IN')} extra msgs`
                      : ''}
                  </p>
                </div>

                <div className="text-right">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                    Total Payable
                  </p>
                  <p className="text-base font-extrabold text-slate-900 tabular-nums">
                    ₹{totalPayableAmount.toLocaleString('en-IN')}
                  </p>
                </div>
              </div>
            )}

            {/* Accepted Payment Methods */}
            <div
              className="pt-2 border-t border-slate-100 space-y-1.5"
              aria-label="Accepted payment methods"
            >
              <p className="text-[10px] font-semibold tracking-wide text-slate-400 text-center">
                All payments accepted
              </p>
              <div className="flex flex-nowrap items-center justify-center gap-1.5 overflow-x-auto no-scrollbar">
                <span
                  title="Visa"
                  aria-label="Visa"
                  className="h-5 px-1.5 rounded bg-white border border-slate-200 inline-flex items-center justify-center shrink-0 shadow-2xs"
                >
                  <svg viewBox="0 0 48 16" className="w-6 h-2.5" aria-hidden="true">
                    <text
                      x="24"
                      y="13"
                      textAnchor="middle"
                      fill="#1A1F71"
                      fontFamily="Arial, sans-serif"
                      fontWeight="900"
                      fontStyle="italic"
                      fontSize="13"
                      letterSpacing="0.5"
                    >
                      VISA
                    </text>
                  </svg>
                </span>

                <span
                  title="Mastercard"
                  aria-label="Mastercard"
                  className="h-5 px-1.5 rounded bg-white border border-slate-200 inline-flex items-center justify-center shrink-0 shadow-2xs"
                >
                  <svg viewBox="0 0 36 22" className="w-4 h-3" aria-hidden="true">
                    <circle cx="13" cy="11" r="8.5" fill="#EB001B" />
                    <circle cx="23" cy="11" r="8.5" fill="#F79E1B" fillOpacity="0.9" />
                  </svg>
                </span>

                <span
                  title="RuPay"
                  aria-label="RuPay"
                  className="h-5 px-1.5 rounded bg-white border border-slate-200 inline-flex items-center justify-center shrink-0 shadow-2xs"
                >
                  <svg viewBox="0 0 60 18" className="w-8 h-2.5" aria-hidden="true">
                    <text
                      x="25"
                      y="13.5"
                      textAnchor="middle"
                      fill="#1E3A8A"
                      fontFamily="Arial, sans-serif"
                      fontWeight="800"
                      fontStyle="italic"
                      fontSize="11.5"
                    >
                      RuPay
                    </text>
                    <polygon points="48,3 54,9 48,15 50.5,9" fill="#F97316" />
                    <polygon points="52.5,3 58.5,9 52.5,15 55,9" fill="#16A34A" />
                  </svg>
                </span>

                <span
                  title="American Express"
                  aria-label="American Express"
                  className="h-5 px-1.5 rounded bg-[#006FCF] border border-[#005BB0] inline-flex items-center justify-center shrink-0 shadow-2xs"
                >
                  <svg viewBox="0 0 42 16" className="w-6 h-2.5" aria-hidden="true">
                    <text
                      x="21"
                      y="12"
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontFamily="Arial, sans-serif"
                      fontWeight="900"
                      fontSize="10"
                      letterSpacing="0.4"
                    >
                      AMEX
                    </text>
                  </svg>
                </span>

                <span
                  title="UPI"
                  aria-label="UPI"
                  className="h-5 px-1.5 rounded bg-white border border-slate-200 inline-flex items-center justify-center shrink-0 shadow-2xs"
                >
                  <svg viewBox="0 0 46 18" className="w-6 h-2.5" aria-hidden="true">
                    <text
                      x="17"
                      y="13.5"
                      textAnchor="middle"
                      fill="#334155"
                      fontFamily="Arial, sans-serif"
                      fontWeight="900"
                      fontStyle="italic"
                      fontSize="12"
                    >
                      UPI
                    </text>
                    <polygon points="32,3 38,9 32,15 34.5,9" fill="#F97316" />
                    <polygon points="36.5,3 42.5,9 36.5,15 39,9" fill="#16A34A" />
                  </svg>
                </span>

                <span
                  title="PhonePe"
                  aria-label="PhonePe"
                  className="h-5 px-1.5 rounded bg-[#5F259F] inline-flex items-center justify-center shrink-0 shadow-2xs"
                >
                  <svg viewBox="0 0 24 24" className="w-3 h-3 shrink-0" fill="none" aria-hidden="true">
                    <path
                      d="M7 7.5h10M13.5 7.5v9M13.5 11.2c0 2-1.4 3.2-3.3 3.2-1.5 0-2.5-.9-2.5-2.3 0-1.3.9-2.2 2.2-2.2h3.6"
                      stroke="#FFFFFF"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M12.2 5.2l2.3 2.3"
                      stroke="#FFFFFF"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>

                <span
                  title="Google Pay"
                  aria-label="Google Pay"
                  className="h-5 px-1.5 rounded bg-white border border-slate-200 inline-flex items-center gap-0.5 justify-center shrink-0 shadow-2xs"
                >
                  <svg viewBox="0 0 24 24" className="w-2.5 h-2.5 shrink-0" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M20.64 12.2c0-.64-.06-1.25-.16-1.84H12v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 21c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.83.86-3.04.86-2.34 0-4.33-1.58-5.04-3.7H3.95v2.33A9 9 0 0 0 12 21Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M6.96 13.72A5.4 5.4 0 0 1 6.68 12c0-.6.1-1.18.28-1.72V7.95H3.95A9 9 0 0 0 3 12c0 1.45.35 2.82.95 4.05l3.01-2.33Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 6.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58C16.46 3.9 14.43 3 12 3a9 9 0 0 0-8.05 4.95l3.01 2.33c.71-2.12 2.7-3.7 5.04-3.7Z"
                    />
                  </svg>
                  <span className="text-[9px] font-bold text-slate-600 tracking-tight leading-none">
                    Pay
                  </span>
                </span>
              </div>
            </div>
          </form>
        </div>

        {/* Bottom-Right Actions Footer */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 pb-[max(0.875rem,env(safe-area-inset-bottom,0px))] border-t border-slate-100 bg-slate-50/70 flex items-center justify-end gap-2 shrink-0">
          {!mandatory && (
            <button
              type="button"
              onClick={requestClose}
              className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Close
            </button>
          )}

          <button
            type="submit"
            form="billing-checkout-form"
            disabled={submitting || !canProceed}
            className="px-5 py-2 rounded-xl bg-[#4F46E5] hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 tabular-nums"
          >
            {submitting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <CreditCard className="w-3.5 h-3.5" />
            )}
            <span>
              {!canProceed
                ? isActivePaidSubscription
                  ? 'Select Plan or WA Pack'
                  : 'Select a Plan'
                : !isSelectedPlanValid && selectedPack
                  ? `Pay ₹${totalPayableAmount.toLocaleString('en-IN')} (+${selectedPack.messages} WA)`
                  : isSameTierCycleUpgrade
                    ? `Switch ${selectedPlanLabel} to Annual · ₹${totalPayableAmount.toLocaleString('en-IN')}`
                    : isSameTierEarlyRenewal
                      ? `Renew ${selectedPlanLabel} (+${
                          selectedCycle === 'ANNUAL' ? '365' : '30'
                        }d) · ₹${totalPayableAmount.toLocaleString('en-IN')}`
                      : isActivePaidSubscription
                        ? `Upgrade to ${selectedPlanLabel} · ₹${totalPayableAmount.toLocaleString('en-IN')}`
                        : isPeriodExpired && currentTier === selectedPlanTier
                          ? `Renew ${selectedPlanLabel} · ₹${totalPayableAmount.toLocaleString('en-IN')}`
                          : `Pay ₹${totalPayableAmount.toLocaleString('en-IN')}`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};