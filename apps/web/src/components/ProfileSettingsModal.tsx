import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Loader2,
  CheckCircle2,
  UserPlus,
  Copy,
  Check,
  Pencil,
  Trash2,
  Power,
  CreditCard,
} from 'lucide-react';
import { apiFetch } from '../lib/apiClient';
import { UpiQrCode } from './UpiQrCode';
import { toast } from './Toast';
import { useLanguage } from '../lib/useLanguage';
import { tr } from '../lib/i18n';
import { getPlanTierVisual, getStorePlanSummary } from '../lib/planTierTheme';

export type SettingsSection = 'profile' | 'upi' | 'password' | 'staff' | 'billing';

interface ProfileSettingsModalProps {
  open: boolean;
  initialSection?: SettingsSection;
  onClose: () => void;
  user: any;
  tenant: any;
  onUpdated?: (nextUser: any, nextTenant: any) => void;
}

const SECTION_TITLES: Record<SettingsSection, string> = {
  profile: 'Manage Profile & Store',
  upi: 'UPI ID & QR Settings',
  password: 'Change Password',
  staff: 'Staff Management',
  billing: 'Subscription & Plan',
};

const TIER_RANK: Record<string, number> = {
  TRIAL: 0,
  STARTER: 1,
  GROWTH: 2,
  PRO: 3,
};

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

const PLAN_OPTIONS: Array<{
  tier: 'STARTER' | 'GROWTH' | 'PRO';
  name: string;
  monthlyPrice: number;
  annualPrice: number;
  waQuota: number;
  staffLimitLabel: string;
  maxStaff: number;
  popular?: boolean;
}> = [
  {
    tier: 'STARTER',
    name: 'Starter',
    monthlyPrice: 999,
    annualPrice: 9990,
    waQuota: 800,
    staffLimitLabel: '1 Staff',
    maxStaff: 1,
  },
  {
    tier: 'GROWTH',
    name: 'Growth',
    monthlyPrice: 1499,
    annualPrice: 14990,
    waQuota: 2500,
    staffLimitLabel: 'Up to 5 Staff',
    maxStaff: 5,
    popular: true,
  },
  {
    tier: 'PRO',
    name: 'Pro',
    monthlyPrice: 2499,
    annualPrice: 24990,
    waQuota: 6000,
    staffLimitLabel: 'Unlimited Staff',
    maxStaff: 999,
  },
];

export const ProfileSettingsModal: React.FC<ProfileSettingsModalProps> = ({
  open,
  initialSection = 'profile',
  onClose,
  user,
  tenant,
  onUpdated,
}) => {
  const { lang } = useLanguage();
  const section: SettingsSection = initialSection;
  const upiInputRef = useRef<HTMLInputElement | null>(null);

  const [fullName, setFullName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [storeName, setStoreName] = useState(tenant?.name || '');
  const [storeAddress, setStoreAddress] = useState(tenant?.address || '');
  const [expressFee, setExpressFee] = useState(String(tenant?.expressFee ?? 40));
  const [gstEnabled, setGstEnabled] = useState(Boolean(tenant?.gstEnabled));

  const [upiId, setUpiId] = useState(tenant?.upiId || tenant?.upiVpa || '');
  const [savingSettings, setSavingSettings] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const [staffList, setStaffList] = useState<any[]>([]);
  const [loadingStaff, setLoadingStaff] = useState(false);
  const [staffName, setStaffName] = useState('');
  const [staffPhone, setStaffPhone] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [creatingStaff, setCreatingStaff] = useState(false);
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [pendingDeleteStaff, setPendingDeleteStaff] = useState<any | null>(null);
  const [sharedCredential, setSharedCredential] = useState<{
    name: string;
    phone: string;
    password: string;
  } | null>(null);
  const [copiedCred, setCopiedCred] = useState(false);

  const [selectedPlanTier, setSelectedPlanTier] = useState<'STARTER' | 'GROWTH' | 'PRO'>(
    (['STARTER', 'GROWTH', 'PRO'].includes(String(tenant?.planTier || '').toUpperCase())
      ? String(tenant.planTier).toUpperCase()
      : 'GROWTH') as 'STARTER' | 'GROWTH' | 'PRO',
  );
  const [selectedCycle, setSelectedCycle] = useState<'MONTHLY' | 'ANNUAL'>(
    String(tenant?.billingCycle || '').toUpperCase() === 'ANNUAL' ? 'ANNUAL' : 'MONTHLY',
  );
  const [initiatingCheckout, setInitiatingCheckout] = useState(false);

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

  const isPeriodExpired = planSummary.accessState === 'EXPIRED';
  const isActivePaidSubscription =
    !isTrialAccount && planSummary.accessState === 'ACTIVE';
  const isWithin7DayRenewalWindow =
    isActivePaidSubscription && remainingMs <= SEVEN_DAYS_MS;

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

  const hasAnyActionablePlan = PLAN_OPTIONS.some((opt) => isPlanSelectable(opt.tier));
  const isSelectedPlanDisabled =
    !isPlanSelectable(selectedPlanTier) ||
    (isActivePaidSubscription && !hasAnyActionablePlan);

  const isSameTierCycleUpgrade =
    isActivePaidSubscription &&
    selectedPlanTier === currentTier &&
    currentCycle === 'MONTHLY' &&
    selectedCycle === 'ANNUAL';

  const isSameTierEarlyRenewal =
    isActivePaidSubscription &&
    selectedPlanTier === currentTier &&
    currentCycle === selectedCycle &&
    isWithin7DayRenewalWindow;

  const maxStaffCount = planSummary.maxStaff;
  const activeStaffCount = staffList.filter((m) => m.isActive !== false).length;
  const staffCapReached =
    currentTier !== 'PRO' && maxStaffCount < 999 && activeStaffCount >= maxStaffCount;

  useEffect(() => {
    if (!open) return;
    setFullName(user?.name || '');
    setPhone(user?.phone || '');
    setStoreName(tenant?.name || '');
    setStoreAddress(tenant?.address || '');
    setExpressFee(String(tenant?.expressFee ?? 40));
    setGstEnabled(Boolean(tenant?.gstEnabled));
    setUpiId(tenant?.upiId || tenant?.upiVpa || '');
    const initCycle: 'MONTHLY' | 'ANNUAL' =
      String(tenant?.billingCycle || '').toUpperCase() === 'ANNUAL' ? 'ANNUAL' : 'MONTHLY';
    setSelectedCycle(initCycle);
    setStatusMessage(null);
    setErrorMessage(null);
    setSharedCredential(null);
    setEditingMemberId(null);
    setPendingDeleteStaff(null);

    if (section === 'billing') {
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
      const paidActive = !summary.isTrial && summary.accessState === 'ACTIVE';

      if (paidActive) {
        const within7Days = remTime <= SEVEN_DAYS_MS;
        if (within7Days) {
          setSelectedPlanTier(initialTier);
        } else {
          const nextUpgrade = PLAN_OPTIONS.find(
            (opt) => (TIER_RANK[opt.tier] || 0) > tierRankVal,
          );
          setSelectedPlanTier(nextUpgrade ? nextUpgrade.tier : initialTier);
        }
      } else {
        setSelectedPlanTier(initialTier);
      }
    }

    if (section === 'upi') {
      setTimeout(() => upiInputRef.current?.focus(), 60);
    }
    if (section === 'staff' && isStoreOwner) {
      loadStaff();
    }
  }, [open, section, user, tenant, isStoreOwner]);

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

  const handleCycleChange = (nextCycle: 'MONTHLY' | 'ANNUAL') => {
    setSelectedCycle(nextCycle);
    if (!isPlanSelectableForCycle(selectedPlanTier, nextCycle)) {
      const firstValid = PLAN_OPTIONS.find((opt) =>
        isPlanSelectableForCycle(opt.tier, nextCycle),
      );
      if (firstValid) {
        setSelectedPlanTier(firstValid.tier);
      }
    }
  };

  const loadStaff = async () => {
    setLoadingStaff(true);
    setErrorMessage(null);
    try {
      const data = await apiFetch('/api/v1/auth/team');
      const filtered = (Array.isArray(data) ? data : []).filter(
        (m: any) => m.id !== user?.id && m.role === 'STAFF',
      );
      setStaffList(filtered);
    } catch (err: any) {
      setStaffList([]);
      setErrorMessage(err?.message || 'Could not load staff accounts.');
    } finally {
      setLoadingStaff(false);
    }
  };

  if (!open) return null;

  const handleSaveProfileOrUpi = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      const profileRes = await apiFetch('/api/v1/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          name: fullName.trim(),
          phone: phone.trim(),
          ...(isStoreOwner
            ? {
                storeName: storeName.trim(),
                upiId: upiId.trim(),
                storeAddress: storeAddress.trim(),
              }
            : {}),
        }),
      }).catch(() => ({
        user: { ...user, name: fullName.trim(), phone: phone.trim() },
        tenant,
      }));

      let updatedTenant = profileRes?.tenant || tenant;
      if (isStoreOwner) {
        const storeRes = await apiFetch('/api/v1/store/settings', {
          method: 'PATCH',
          body: JSON.stringify({
            name: storeName.trim(),
            upiId: upiId.trim(),
            address: storeAddress.trim(),
            expressFee: Math.max(0, Number(expressFee) || 0),
            gstEnabled,
          }),
        }).catch(() => null);

        updatedTenant = {
          ...tenant,
          ...(updatedTenant || {}),
          ...(storeRes?.tenant || storeRes || {}),
          name: storeName.trim() || tenant?.name,
          upiId: upiId.trim(),
          address: storeAddress.trim(),
          expressFee: Math.max(0, Number(expressFee) || 0),
          gstEnabled,
        };
      }

      onUpdated?.(
        profileRes?.user || { ...user, name: fullName.trim(), phone: phone.trim() },
        updatedTenant,
      );
      const okMsg =
        section === 'upi'
          ? 'Store UPI ID & QR settings saved.'
          : 'Profile & store settings saved.';
      toast.success('Saved', okMsg);
      onClose();
    } catch (err: any) {
      const msg = err?.message || 'Could not save changes.';
      setErrorMessage(msg);
      toast.error('Save Failed', msg);
    } finally {
      setSavingSettings(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);
    setErrorMessage(null);
    if (newPassword !== confirmPassword) {
      setErrorMessage('New passwords do not match.');
      return;
    }
    setSavingPassword(true);
    try {
      await apiFetch('/api/v1/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Password Updated', 'Your login password has been changed.');
      onClose();
    } catch (err: any) {
      const msg = err?.message || 'Could not update password.';
      setErrorMessage(msg);
      toast.error('Update Failed', msg);
    } finally {
      setSavingPassword(false);
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (staffCapReached) {
      const capMsg = `Your ${planVisual.shortLabel} plan allows up to ${maxStaffCount} active staff login(s). Upgrade plan to add more staff.`;
      setErrorMessage(capMsg);
      toast.error('Staff Limit Reached', capMsg);
      return;
    }
    setCreatingStaff(true);
    setErrorMessage(null);
    try {
      const created = await apiFetch('/api/v1/auth/team', {
        method: 'POST',
        body: JSON.stringify({
          name: staffName.trim(),
          phone: staffPhone.replace(/\D/g, '').slice(0, 10),
          password: staffPassword.trim(),
        }),
      });
      setSharedCredential({
        name: created.name,
        phone: created.phone,
        password: created.temporaryPassword || staffPassword.trim(),
      });
      setStaffName('');
      setStaffPhone('');
      setStaffPassword('');
      await loadStaff();
      toast.success('Staff Added', `${created.name} can now sign in.`);
    } catch (err: any) {
      const msg = err?.message || 'Could not create staff login.';
      setErrorMessage(msg);
      toast.error('Error', msg);
    } finally {
      setCreatingStaff(false);
    }
  };

  const handleStartSubscriptionCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSelectedPlanDisabled) return;
    setInitiatingCheckout(true);
    setStatusMessage(null);
    setErrorMessage(null);

    try {
      const RazorpayCtor = (window as any).Razorpay;
      if (typeof RazorpayCtor !== 'function') {
        throw new Error(
          'Razorpay Checkout script did not load. Ensure https://checkout.razorpay.com/v1/checkout.js is included.',
        );
      }

      const orderRes = await apiFetch('/api/v1/billing/create-order', {
        method: 'POST',
        body: JSON.stringify({
          planTier: selectedPlanTier,
          billingCycle: selectedCycle,
        }),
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
        amount: orderRes.amount,
        currency: orderRes.currency || 'INR',
        name: 'VastraDesk',
        description: `${selectedPlanTier} (${selectedCycle === 'ANNUAL' ? 'Annual' : 'Monthly'}) Subscription`,
        order_id: orderRes.order_id,
        prefill: {
          name: fullName || user?.name || '',
          contact: phone || user?.phone || '',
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
              }),
            });

            if (verifyRes?.tenant) {
              onUpdated?.(user, { ...tenant, ...verifyRes.tenant });
            }
            toast.success(
              'Subscription Active',
              `Plan updated to ${selectedPlanTier} (${selectedCycle.toLowerCase()}).`,
            );
            setInitiatingCheckout(false);
            onClose();
          } catch (err: any) {
            const msg = err?.message || 'Payment verification failed.';
            setErrorMessage(msg);
            toast.error('Verification Failed', msg);
            setInitiatingCheckout(false);
          }
        },
        modal: {
          ondismiss: () => {
            setInitiatingCheckout(false);
            setErrorMessage('Payment was cancelled before completion.');
            toast.error('Payment Cancelled', 'Checkout window closed.');
          },
        },
      });

      rzp.on('payment.failed', (failedEvent: any) => {
        setInitiatingCheckout(false);
        const msg =
          failedEvent?.error?.description ||
          failedEvent?.error?.reason ||
          'Razorpay payment failed. Please try again.';
        setErrorMessage(msg);
        toast.error('Payment Failed', msg);
      });

      rzp.open();
    } catch (err: any) {
      const msg = err?.message || 'Could not initiate subscription payment.';
      setErrorMessage(msg);
      toast.error('Billing Error', msg);
      setInitiatingCheckout(false);
    }
  };

  const handleSaveEditStaff = async (memberId: string) => {
    setSavingEdit(true);
    try {
      await apiFetch(`/api/v1/auth/team/${memberId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editName.trim(),
          phone: editPhone.replace(/\D/g, '').slice(0, 10),
        }),
      });
      setEditingMemberId(null);
      await loadStaff();
      toast.success('Staff Updated', 'Staff details saved.');
    } catch (err: any) {
      toast.error('Update Failed', err?.message || 'Could not update staff.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleStaffActive = async (member: any) => {
    try {
      await apiFetch(`/api/v1/auth/team/${member.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !member.isActive }),
      });
      await loadStaff();
    } catch (err: any) {
      toast.error('Update Failed', err?.message || 'Could not toggle staff status.');
    }
  };

  const handleConfirmDeleteStaff = async () => {
    if (!pendingDeleteStaff) return;
    const member = pendingDeleteStaff;
    try {
      await apiFetch(`/api/v1/auth/team/${member.id}`, { method: 'DELETE' });
      setPendingDeleteStaff(null);
      await loadStaff();
      toast.success('Staff Removed', `${member.name} removed.`);
    } catch (err: any) {
      toast.error('Delete Failed', err?.message || 'Could not remove staff.');
    }
  };

  const copyCredential = async () => {
    if (!sharedCredential) return;
    await navigator.clipboard
      .writeText(
        `Login ID: ${sharedCredential.phone}\nPassword: ${sharedCredential.password}`,
      )
      .catch(() => {});
    setCopiedCred(true);
    setTimeout(() => setCopiedCred(false), 2000);
  };

  const selectedPlanObj = PLAN_OPTIONS.find((p) => p.tier === selectedPlanTier);
  const selectedPlanLabel = selectedPlanObj?.name || selectedPlanTier;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-2xs flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-hidden overscroll-contain"
    >
      <div className="bg-white text-slate-900 border border-slate-200 rounded-t-3xl sm:rounded-3xl max-w-2xl w-full max-h-[92dvh] overflow-hidden overscroll-contain shadow-2xl flex flex-col">
        {/* Title Header */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">
              {tr(SECTION_TITLES[section], lang)}
            </h2>
            <p className="text-xs text-slate-500">
              {user?.name || 'User'} · {role}
              {tenant?.storeCode ? ` · ${tenant.storeCode}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <div className="p-4 sm:p-6 overflow-y-auto overscroll-contain space-y-4 bg-white flex-1">
          {statusMessage && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{statusMessage}</span>
            </div>
          )}

          {errorMessage && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
              {errorMessage}
            </div>
          )}

          {section === 'profile' && (
            <form
              id="profile-settings-form"
              onSubmit={handleSaveProfileOrUpi}
              className="space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {tr('Full Name', lang)}
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {tr('Mobile Number', lang)}
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 tabular-nums"
                  />
                </div>
              </div>

              {isStoreOwner && tenant && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {tr('Store Name', lang)}
                    </label>
                    <input
                      type="text"
                      value={storeName}
                      onChange={(e) => setStoreName(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {tr('Express Fee (₹)', lang)}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={expressFee}
                      onChange={(e) => setExpressFee(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 tabular-nums"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {tr('Store Address', lang)}
                    </label>
                    <input
                      type="text"
                      value={storeAddress}
                      onChange={(e) => setStoreAddress(e.target.value)}
                      placeholder="Store address"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                    />
                  </div>
                  <label className="sm:col-span-2 flex items-center justify-between rounded-2xl border border-slate-200 bg-[#F8FAFC] px-4 py-3 cursor-pointer">
                    <span className="text-xs font-bold text-slate-800">
                      {tr('Enable GST on Bills', lang)}
                    </span>
                    <input
                      type="checkbox"
                      checked={gstEnabled}
                      onChange={(e) => setGstEnabled(e.target.checked)}
                      className="w-4 h-4 accent-[#4F46E5] rounded"
                    />
                  </label>
                </div>
              )}
            </form>
          )}

          {section === 'upi' && (
            <form
              id="upi-settings-form"
              onSubmit={handleSaveProfileOrUpi}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {tr('Store UPI ID (VPA)', lang)}
                </label>
                <input
                  ref={upiInputRef}
                  type="text"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="yourstore@upi"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                />
              </div>

              {upiId.trim() && (
                <UpiQrCode
                  upiId={upiId.trim()}
                  payeeName={storeName || tenant?.name || 'Store'}
                  orderNumber="PREVIEW"
                  compact
                />
              )}
            </form>
          )}

          {section === 'password' && (
            <form
              id="password-settings-form"
              onSubmit={handleChangePassword}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {tr('Current Password', lang)}
                </label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {tr('New Password', lang)}
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Confirm {tr('New Password', lang)}
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                />
              </div>
            </form>
          )}

          {section === 'staff' && isStoreOwner && (
            <div className="space-y-4">
              <div className="p-3 rounded-2xl bg-indigo-50/70 border border-indigo-200/80 flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">
                  Plan Staff Allocation ({planVisual.shortLabel})
                </span>
                <span className="font-extrabold text-[#4338CA] tabular-nums">
                  {activeStaffCount} /{' '}
                  {currentTier === 'PRO' || maxStaffCount >= 999 ? 'Unlimited' : maxStaffCount} active
                  staff
                </span>
              </div>

              {sharedCredential && (
                <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-2">
                  <div className="text-xs text-emerald-900">
                    <strong>{sharedCredential.name}</strong> · ID: {sharedCredential.phone} · Pass:{' '}
                    <strong>{sharedCredential.password}</strong>
                  </div>
                  <button
                    type="button"
                    onClick={copyCredential}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1 shrink-0"
                  >
                    {copiedCred ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedCred ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              )}

              {pendingDeleteStaff && (
                <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-rose-900">
                    Remove <strong>{pendingDeleteStaff.name}</strong> from counter staff?
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPendingDeleteStaff(null)}
                      className="px-3 py-1 rounded-lg bg-white border border-slate-200 font-semibold text-slate-700"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmDeleteStaff}
                      className="px-3 py-1 rounded-lg bg-rose-600 text-white font-bold"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              )}

              <form
                id="add-staff-form"
                onSubmit={handleAddStaff}
                className="p-4 rounded-2xl border border-slate-200 bg-[#F8FAFC] space-y-3"
              >
                <p className="text-xs font-extrabold text-slate-900 inline-flex items-center gap-1.5">
                  <UserPlus className="w-4 h-4 text-[#4F46E5]" />
                  <span>{tr('Add Counter Staff', lang)}</span>
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    required
                    disabled={staffCapReached}
                    placeholder="Staff name"
                    value={staffName}
                    onChange={(e) => setStaffName(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 disabled:opacity-60"
                  />
                  <input
                    type="tel"
                    required
                    maxLength={10}
                    disabled={staffCapReached}
                    placeholder="10-digit mobile"
                    value={staffPhone}
                    onChange={(e) => setStaffPhone(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 tabular-nums disabled:opacity-60"
                  />
                  <input
                    type="password"
                    required
                    minLength={6}
                    disabled={staffCapReached}
                    placeholder="Password"
                    value={staffPassword}
                    onChange={(e) => setStaffPassword(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 disabled:opacity-60"
                  />
                </div>
              </form>

              {loadingStaff ? (
                <div className="py-6 text-center text-xs text-slate-400">Loading staff...</div>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
                  {staffList.map((member) => (
                    <div
                      key={member.id}
                      className="px-4 py-3 bg-white flex flex-wrap items-center justify-between gap-2"
                    >
                      {editingMemberId === member.id ? (
                        <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
                          />
                          <input
                            type="tel"
                            maxLength={10}
                            value={editPhone}
                            onChange={(e) => setEditPhone(e.target.value)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs tabular-nums"
                          />
                          <button
                            type="button"
                            disabled={savingEdit}
                            onClick={() => handleSaveEditStaff(member.id)}
                            className="px-3 py-1.5 rounded-lg bg-[#4F46E5] text-white text-xs font-semibold"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingMemberId(null)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <>
                          <div>
                            <p className="text-xs font-bold text-slate-900">{member.name}</p>
                            <p className="text-[11px] text-slate-500 tabular-nums">{member.phone}</p>
                          </div>
                          <div className="flex items-center gap-1.5 ml-auto">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMemberId(member.id);
                                setEditName(member.name);
                                setEditPhone(member.phone);
                              }}
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                              title="Edit staff"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleStaffActive(member)}
                              className={`p-1.5 rounded-lg border ${
                                member.isActive
                                  ? 'border-amber-200 text-amber-600'
                                  : 'border-emerald-200 text-emerald-600'
                              }`}
                              title={member.isActive ? 'Disable login' : 'Enable login'}
                            >
                              <Power className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDeleteStaff(member)}
                              className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                              title="Remove staff"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {section === 'billing' && isStoreOwner && (
            <form
              id="billing-checkout-form"
              onSubmit={handleStartSubscriptionCheckout}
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
                      className={`px-2.5 py-0.5 rounded-full font-extrabold inline-flex items-center gap-1 ${planVisual.badgeClass}`}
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
                      className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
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
                    Monthly WhatsApp Quota:{' '}
                    <strong className="text-slate-900">
                      {Number(tenant?.waUsedCurrent ?? 0)} / {planSummary.waQuota}
                    </strong>{' '}
                    <span className="text-slate-400">(resets monthly)</span>
                  </p>
                </div>
              </div>

              {/* Billing Cycle Toggle Above Plan Cards */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800">
                  {isActivePaidSubscription ? 'Upgrade or Extend Plan' : 'Choose a Plan'}
                </span>
                <div className="inline-flex items-center gap-2">
                  <span className="text-[11px] font-semibold text-emerald-700">
                    Annual saves 2 months
                  </span>
                  <div className="inline-flex rounded-xl border border-slate-200 bg-[#F8FAFC] p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => handleCycleChange('MONTHLY')}
                      className={`px-3 py-1 rounded-lg font-bold transition ${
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
                      className={`px-3 py-1 rounded-lg font-bold transition ${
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

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-stretch pt-1">
                {PLAN_OPTIONS.map((opt) => {
                  const selectable = isPlanSelectable(opt.tier);
                  const chosen = selectedPlanTier === opt.tier && selectable;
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
                  const price = selectedCycle === 'ANNUAL' ? opt.annualPrice : opt.monthlyPrice;

                  const tv = getPlanTierVisual(opt.tier);
                  return (
                    <button
                      key={opt.tier}
                      type="button"
                      disabled={!selectable}
                      onClick={() => selectable && setSelectedPlanTier(opt.tier)}
                      className={`text-left rounded-2xl border transition overflow-hidden flex flex-col justify-between ${
                        !selectable
                          ? `${tv.cardClass} opacity-65 cursor-not-allowed`
                          : chosen
                            ? tv.cardSelectedClass
                            : tv.cardClass
                      }`}
                    >
                      {opt.popular ? (
                        <div className="w-full py-1 px-2 bg-[#3F3F46] text-white text-[10px] font-bold tracking-wide text-center">
                          Most Popular
                        </div>
                      ) : null}

                      <div
                        className={`p-4 flex-1 flex flex-col justify-between gap-2 ${
                          !opt.popular ? 'pt-6' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <p className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                            <span>{tv.emoji}</span>
                            <span>{opt.name}</span>
                          </p>
                          {canSwitchToAnnualHere ? (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold">
                              Switch to Annual
                            </span>
                          ) : canRenewEarlyHere ? (
                            <span className="px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-bold">
                              Renew Early
                            </span>
                          ) : isCurrentTierCard ? (
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${tv.buttonClass}`}
                            >
                              Current Plan
                            </span>
                          ) : isLowerOrCurrentLocked ? (
                            <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-600 text-[10px] font-bold">
                              Included
                            </span>
                          ) : null}
                        </div>
                        <p className={`text-lg font-extrabold tabular-nums ${tv.priceClass}`}>
                          ₹{price.toLocaleString('en-IN')}
                          <span className="text-[11px] font-medium text-slate-500">
                            /{selectedCycle === 'ANNUAL' ? 'yr' : 'mo'}
                          </span>
                        </p>
                        <p className="text-[11px] text-slate-600 tabular-nums">
                          {opt.waQuota.toLocaleString('en-IN')} WA/mo · {opt.staffLimitLabel}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Accepted Payment Methods */}
              <div
                className="pt-2.5 border-t border-slate-100 space-y-1.5"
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
          )}
        </div>

        {/* Bottom-Right Actions Footer */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 pb-[max(0.875rem,env(safe-area-inset-bottom,0px))] border-t border-slate-100 bg-slate-50/70 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Close
          </button>

          {section === 'profile' && (
            <button
              type="submit"
              form="profile-settings-form"
              disabled={savingSettings}
              className="px-5 py-2 rounded-xl bg-[#4F46E5] hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              {savingSettings && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{tr('Save', lang)}</span>
            </button>
          )}

          {section === 'upi' && (
            <button
              type="submit"
              form="upi-settings-form"
              disabled={savingSettings}
              className="px-5 py-2 rounded-xl bg-[#4F46E5] hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              {savingSettings && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{tr('Save', lang)}</span>
            </button>
          )}

          {section === 'password' && (
            <button
              type="submit"
              form="password-settings-form"
              disabled={savingPassword}
              className="px-5 py-2 rounded-xl bg-[#4F46E5] hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              {savingPassword && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{tr('Update Password', lang)}</span>
            </button>
          )}

          {section === 'staff' && isStoreOwner && (
            <button
              type="submit"
              form="add-staff-form"
              disabled={creatingStaff || staffCapReached}
              className="px-5 py-2 rounded-xl bg-[#4F46E5] hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              {creatingStaff && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{tr('Create Staff Login', lang)}</span>
            </button>
          )}

          {section === 'billing' && isStoreOwner && (
            <button
              type="submit"
              form="billing-checkout-form"
              disabled={initiatingCheckout || isSelectedPlanDisabled}
              className="px-5 py-2 rounded-xl bg-[#4F46E5] hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              {initiatingCheckout ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CreditCard className="w-3.5 h-3.5" />
              )}
              <span>
                {!hasAnyActionablePlan && isActivePaidSubscription
                  ? 'Top Tier Active'
                  : isSelectedPlanDisabled
                    ? 'Select an Upgrade Plan'
                    : isSameTierCycleUpgrade
                      ? `Switch ${selectedPlanLabel} to Annual`
                      : isSameTierEarlyRenewal
                        ? `Renew ${selectedPlanLabel} (+${
                            selectedCycle === 'ANNUAL' ? '365' : '30'
                          }d)`
                        : isActivePaidSubscription
                          ? `Upgrade to ${selectedPlanLabel}`
                          : isPeriodExpired && currentTier === selectedPlanTier
                            ? `Renew ${selectedPlanLabel}`
                            : 'Continue to Payment'}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};