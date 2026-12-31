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
} from 'lucide-react';
import { apiFetch } from '../lib/apiClient';
import { UpiQrCode } from './UpiQrCode';
import { toast } from './Toast';
import { useLanguage } from '../lib/useLanguage';
import { tr } from '../lib/i18n';
import { getStorePlanSummary } from '../lib/planTierTheme';

export type SettingsSection = 'profile' | 'upi' | 'password' | 'staff' | 'billing';

interface ProfileSettingsModalProps {
  open: boolean;
  initialSection?: SettingsSection;
  onClose: () => void;
  user: any;
  tenant: any;
  onOpenSubscription?: () => void;
  onUpdated?: (nextUser: any, nextTenant: any) => void;
}

const SECTION_TITLES: Record<SettingsSection, string> = {
  profile: 'Manage Profile & Store',
  upi: 'UPI ID & QR Settings',
  password: 'Change Password',
  staff: 'Staff Management',
  billing: 'Subscription & Plan',
};

export const ProfileSettingsModal: React.FC<ProfileSettingsModalProps> = ({
  open,
  initialSection = 'profile',
  onClose,
  user,
  tenant,
  onOpenSubscription,
  onUpdated,
}) => {
  const { lang } = useLanguage();
  const section: SettingsSection = initialSection;
  const upiInputRef = useRef<HTMLInputElement | null>(null);

  const [fullName, setFullName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [storeName, setStoreName] = useState(tenant?.name || '');
  const [storeAddress, setStoreAddress] = useState(tenant?.address || '');
  const [pickupEnabled, setPickupEnabled] = useState(Boolean(tenant?.pickupEnabled));
  const [servicePincodesText, setServicePincodesText] = useState<string>(
    Array.isArray(tenant?.servicePincodes) ? tenant.servicePincodes.join(', ') : '',
  );
  const [copiedPickupUrl, setCopiedPickupUrl] = useState(false);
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
  const [staffType, setStaffType] = useState<'COUNTER_STAFF' | 'DELIVERY_PARTNER'>(
    'COUNTER_STAFF',
  );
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

  const role = String(user?.role || 'OWNER').toUpperCase();
  const isStoreOwner = role === 'OWNER' || role === 'SUPER_ADMIN';

  const planSummary = getStorePlanSummary(tenant);
  const currentTier = planSummary.tier;
  const planVisual = planSummary.visual;

  const monthlyQuota = Math.max(0, Number(tenant?.waQuotaMonthly ?? planSummary.waQuota ?? 0));
  const waUsed = Math.max(0, Number(tenant?.waUsedCurrent ?? 0));
  const waAddonRemaining = Math.max(0, Number(tenant?.waAddonRemaining ?? 0));
  const totalQuota = monthlyQuota + waAddonRemaining;
  const remainingQuota = Math.max(0, totalQuota - waUsed);

  const maxStaffCount = planSummary.maxStaff;
  const activeCounterStaffCount = staffList.filter(
    (m) => m.isActive !== false && !m.isDeliveryPartner,
  ).length;
  const activePartnerCount = staffList.filter(
    (m) => m.isActive !== false && Boolean(m.isDeliveryPartner),
  ).length;
  const activeStaffCount = activeCounterStaffCount;
  const staffCapReached =
    staffType === 'COUNTER_STAFF' &&
    currentTier !== 'PRO' &&
    maxStaffCount < 999 &&
    activeCounterStaffCount >= maxStaffCount;

  useEffect(() => {
    if (!open) return;
    if (section === 'billing' && isStoreOwner && onOpenSubscription) {
      onClose();
      onOpenSubscription();
      return;
    }

    setFullName(user?.name || '');
    setPhone(user?.phone || '');
    setStoreName(tenant?.name || '');
    setStoreAddress(tenant?.address || '');
    setPickupEnabled(Boolean(tenant?.pickupEnabled));
    setServicePincodesText(
      Array.isArray(tenant?.servicePincodes) ? tenant.servicePincodes.join(', ') : '',
    );
    setCopiedPickupUrl(false);
    setExpressFee(String(tenant?.expressFee ?? 40));
    setGstEnabled(Boolean(tenant?.gstEnabled));
    setUpiId(tenant?.upiId || tenant?.upiVpa || '');
    setStatusMessage(null);
    setErrorMessage(null);
    setSharedCredential(null);
    setEditingMemberId(null);
    setPendingDeleteStaff(null);

    let focusTimer: number | null = null;
    if (section === 'upi') {
      focusTimer = window.setTimeout(() => upiInputRef.current?.focus(), 60);
    }
    if (section === 'staff' && isStoreOwner) {
      loadStaff();
    }
    return () => {
      if (focusTimer !== null) {
        window.clearTimeout(focusTimer);
      }
    };
  }, [open, section, user, tenant, isStoreOwner, onClose, onOpenSubscription]);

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

  if (!open || (section === 'billing' && isStoreOwner)) return null;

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
        const parsedPincodes: string[] = Array.from(
          new Set(
            servicePincodesText
              .split(/[\s,;]+/)
              .map((v: string) => v.replace(/\D/g, ''))
              .filter((v: string) => v.length === 6),
          ),
        );
        const storeRes = await apiFetch('/api/v1/store/settings', {
          method: 'PATCH',
          body: JSON.stringify({
            name: storeName.trim(),
            upiId: upiId.trim(),
            address: storeAddress.trim(),
            pickupEnabled,
            servicePincodes: parsedPincodes,
            expressFee: Math.max(0, Number(expressFee) || 0),
            gstEnabled,
          }),
        }).catch(() => null);

        const merged = {
          ...tenant,
          ...(updatedTenant || {}),
          ...(storeRes?.tenant || storeRes || {}),
        };

        updatedTenant = {
          ...merged,
          name: storeName.trim() || tenant?.name,
          upiId: upiId.trim(),
          address: storeAddress.trim(),
          pickupEnabled:
            merged.pickupEnabled !== undefined ? Boolean(merged.pickupEnabled) : pickupEnabled,
          servicePincodes: Array.isArray(merged.servicePincodes)
            ? merged.servicePincodes
            : parsedPincodes,
          expressFee: Math.max(0, Number(expressFee) || 0),
          gstEnabled,
          waQuotaMonthly:
            merged.waQuotaMonthly !== undefined ? Number(merged.waQuotaMonthly) : monthlyQuota,
          waUsedCurrent:
            merged.waUsedCurrent !== undefined ? Number(merged.waUsedCurrent) : waUsed,
          waAddonRemaining:
            merged.waAddonRemaining !== undefined
              ? Number(merged.waAddonRemaining)
              : waAddonRemaining,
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
          staffType,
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
      toast.success(
        staffType === 'DELIVERY_PARTNER' ? 'Delivery Partner Added' : 'Staff Added',
        staffType === 'DELIVERY_PARTNER'
          ? `${created.name} can sign in at /rider (Delivery Run Sheet only).`
          : `${created.name} can now sign in.`,
      );
    } catch (err: any) {
      const msg = err?.message || 'Could not create staff login.';
      setErrorMessage(msg);
      toast.error('Error', msg);
    } finally {
      setCreatingStaff(false);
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
                  <div className="sm:col-span-2 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4 space-y-3">
                    <label className="flex items-center justify-between gap-3 cursor-pointer">
                      <div>
                        <span className="text-xs font-bold text-slate-900 block">
                          Enable Doorstep Pickup &amp; Drop
                        </span>
                        <span className="text-[11px] text-slate-500">
                          Accept zero-fee doorstep pickup bookings by pincode &amp; store link
                        </span>
                      </div>
                      <input
                        type="checkbox"
                        checked={pickupEnabled}
                        onChange={(e) => setPickupEnabled(e.target.checked)}
                        className="w-4 h-4 accent-[#4F46E5] rounded shrink-0"
                      />
                    </label>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Serviceable Pincodes (6-digit, comma-separated)
                      </label>
                      <input
                        type="text"
                        value={servicePincodesText}
                        onChange={(e) => setServicePincodesText(e.target.value)}
                        placeholder="e.g. 500090, 500072, 500049"
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 tabular-nums"
                      />
                    </div>
                    {tenant?.storeCode && (
                      <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                        <span className="text-slate-600 truncate">
                          Booking link:{' '}
                          <strong className="text-slate-900">/p/{tenant.storeCode}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            const link = `${window.location.origin}/p/${encodeURIComponent(
                              tenant.storeCode,
                            )}`;
                            await navigator.clipboard.writeText(link).catch(() => {});
                            setCopiedPickupUrl(true);
                            setTimeout(() => setCopiedPickupUrl(false), 2000);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold shrink-0"
                        >
                          {copiedPickupUrl ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              Copy Link
                            </>
                          )}
                        </button>
                      </div>
                    )}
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
                  <div className="sm:col-span-2 rounded-2xl border border-slate-200/80 bg-slate-50 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                    <span className="font-semibold text-slate-700">WhatsApp Quota</span>
                    <span className="font-extrabold text-slate-900">
                      {waUsed.toLocaleString('en-IN')} / {totalQuota.toLocaleString('en-IN')}{' '}
                      <span className="text-emerald-700">
                        ({remainingQuota.toLocaleString('en-IN')} left)
                      </span>
                      {waAddonRemaining > 0 && (
                        <span className="text-indigo-700 font-semibold">
                          {' '}
                          · {monthlyQuota.toLocaleString('en-IN')}/mo +{' '}
                          {waAddonRemaining.toLocaleString('en-IN')} add-on
                        </span>
                      )}
                    </span>
                  </div>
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
                  showCopyButton={false}
                  label="Store UPI QR Preview"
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
              <div className="p-3 rounded-2xl bg-indigo-50/70 border border-indigo-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-700">
                  Team Allocation ({planVisual.shortLabel})
                </span>
                <span className="font-extrabold text-[#4338CA] tabular-nums">
                  {activeStaffCount} /{' '}
                  {currentTier === 'PRO' || maxStaffCount >= 999 ? 'Unlimited' : maxStaffCount}{' '}
                  counter staff · {activePartnerCount} delivery partner
                  {activePartnerCount === 1 ? '' : 's'}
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
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-extrabold text-slate-900 inline-flex items-center gap-1.5">
                    <UserPlus className="w-4 h-4 text-[#4F46E5]" />
                    <span>Add Team Member</span>
                  </p>
                  <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setStaffType('COUNTER_STAFF')}
                      className={`px-2.5 py-1 rounded-lg font-bold transition ${
                        staffType === 'COUNTER_STAFF'
                          ? 'bg-[#4F46E5] text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Counter Staff
                    </button>
                    <button
                      type="button"
                      onClick={() => setStaffType('DELIVERY_PARTNER')}
                      className={`px-2.5 py-1 rounded-lg font-bold transition ${
                        staffType === 'DELIVERY_PARTNER'
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Delivery Partner
                    </button>
                  </div>
                </div>
                {staffType === 'DELIVERY_PARTNER' && (
                  <p className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-1.5">
                    Locked strictly to the mobile Delivery Run Sheet (/rider) — cannot view counter billing, orders, or reports.
                  </p>
                )}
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
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className="text-xs font-bold text-slate-900">{member.name}</p>
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                  member.isDeliveryPartner
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {member.isDeliveryPartner ? 'Delivery Partner' : 'Counter Staff'}
                              </span>
                            </div>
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
        </div>
      </div>
    </div>
  );
};