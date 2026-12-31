import React, { useEffect, useState } from 'react';
import {
  User,
  Lock,
  Users,
  X,
  Loader2,
  CheckCircle2,
  KeyRound,
  UserPlus,
  Copy,
  Check,
  Store,
  Pencil,
  Trash2,
  Power,
  Sparkles,
  Eye,
  EyeOff,
} from 'lucide-react';
import { apiFetch } from '../lib/apiClient';
import { getPlanTierVisual } from '../lib/planTierTheme';
import { UpiQrCode } from './UpiQrCode';
import { toast } from './Toast';

interface ProfileModalProps {
  open: boolean;
  onClose: () => void;
  user: any;
  tenant: any;
  onUpdated: (nextUser: any, nextTenant: any) => void;
}

function resolveEffectivePlanTier(rawTier: unknown, subStatus: unknown): string {
  const statusUpper = String(subStatus || '').trim().toUpperCase();
  const tierUpper = String(rawTier || '').trim().toUpperCase();
  if (statusUpper === 'TRIALING' || !tierUpper || tierUpper === 'TRIAL') {
    return 'TRIAL';
  }
  return tierUpper;
}

const INPUT_CLASS =
  'w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/80 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500 transition';

export const ProfileModal: React.FC<ProfileModalProps> = ({
  open,
  onClose,
  user,
  tenant,
  onUpdated,
}) => {
  const [tab, setTab] = useState<'account' | 'password' | 'team'>('account');

  // Account & Store fields
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [storeName, setStoreName] = useState(tenant?.name || '');
  const [upiId, setUpiId] = useState(tenant?.upiId || tenant?.upiVpa || '');
  const [storePhone, setStorePhone] = useState(tenant?.phone || '');
  const [storeAddress, setStoreAddress] = useState(tenant?.address || '');
  const [expressFee, setExpressFee] = useState(String(tenant?.expressFee ?? 40));
  const [gstEnabled, setGstEnabled] = useState(Boolean(tenant?.gstEnabled));
  const [gstin, setGstin] = useState(tenant?.gstin || '');
  const [gstRate, setGstRate] = useState(String(tenant?.gstRate ?? 18));
  const [gstInclusive, setGstInclusive] = useState(Boolean(tenant?.gstInclusive));
  const [savingAccount, setSavingAccount] = useState(false);
  const [accountMsg, setAccountMsg] = useState<string | null>(null);
  const [accountErr, setAccountErr] = useState<string | null>(null);

  // Change password fields
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPwd, setShowCurrentPwd] = useState(false);
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [showConfirmPwd, setShowConfirmPwd] = useState(false);
  const [savingPwd, setSavingPwd] = useState(false);
  const [pwdMsg, setPwdMsg] = useState<string | null>(null);
  const [pwdErr, setPwdErr] = useState<string | null>(null);

  // Staff CRUD & Password Reset state (Store Owners only)
  const [team, setTeam] = useState<any[]>([]);
  const [loadingTeam, setLoadingTeam] = useState(false);
  const [teamError, setTeamError] = useState<string | null>(null);

  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffPhone, setNewStaffPhone] = useState('');
  const [newStaffPwd, setNewStaffPwd] = useState('Staff@123');
  const [addingStaff, setAddingStaff] = useState(false);

  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [resetTargetMember, setResetTargetMember] = useState<any | null>(null);
  const [resetPwdInput, setResetPwdInput] = useState('Welcome@123');
  const [resettingPwd, setResettingPwd] = useState(false);

  const [confirmDeleteMember, setConfirmDeleteMember] = useState<any | null>(null);

  const [busyMemberId, setBusyMemberId] = useState<string | null>(null);
  const [sharedCredential, setSharedCredential] = useState<{
    name: string;
    phone: string;
    password: string;
  } | null>(null);
  const [copiedCred, setCopiedCred] = useState(false);

  const role = String(user?.role || '').trim().toUpperCase();
  const isStoreOwner = role === 'OWNER';
  const isSuperAdmin = role === 'SUPER_ADMIN';

  const effectivePlanTier = resolveEffectivePlanTier(
    tenant?.planTier,
    tenant?.subscriptionStatus,
  );
  const effectiveSubStatus = String(
    tenant?.subscriptionStatus || (effectivePlanTier === 'TRIAL' ? 'TRIALING' : 'ACTIVE'),
  ).toUpperCase();
  const planVisual = getPlanTierVisual(effectivePlanTier);
  const defaultWaQuota =
    tenant?.waQuotaMonthly ??
    (effectivePlanTier === 'TRIAL'
      ? 150
      : effectivePlanTier === 'GROWTH'
        ? 2500
        : effectivePlanTier === 'PRO'
          ? 6000
          : 800);

  useEffect(() => {
    if (!open) return;
    setTab('account');
    setName(user?.name || '');
    setPhone(user?.phone || '');
    setStoreName(tenant?.name || '');
    setUpiId(tenant?.upiId || tenant?.upiVpa || '');
    setStorePhone(tenant?.phone || '');
    setStoreAddress(tenant?.address || '');
    setExpressFee(String(tenant?.expressFee ?? 40));
    setGstEnabled(Boolean(tenant?.gstEnabled));
    setGstin(tenant?.gstin || '');
    setGstRate(String(tenant?.gstRate ?? 18));
    setGstInclusive(Boolean(tenant?.gstInclusive));
    setAccountMsg(null);
    setAccountErr(null);
    setPwdMsg(null);
    setPwdErr(null);
    setShowCurrentPwd(false);
    setShowNewPwd(false);
    setShowConfirmPwd(false);
    setTeamError(null);
    setSharedCredential(null);
    setEditingMemberId(null);
    setResetTargetMember(null);
    setConfirmDeleteMember(null);
  }, [open, user, tenant]);

  const loadTeam = async () => {
    if (!isStoreOwner) return;
    setLoadingTeam(true);
    setTeamError(null);
    try {
      const data = await apiFetch('/api/v1/auth/team');
      const filtered = (Array.isArray(data) ? data : []).filter(
        (m: any) => m.id !== user?.id && m.role === 'STAFF',
      );
      setTeam(filtered);
    } catch (err: any) {
      setTeam([]);
      setTeamError(err?.message || 'Could not load staff list.');
    } finally {
      setLoadingTeam(false);
    }
  };

  useEffect(() => {
    if (open && tab === 'team' && isStoreOwner) {
      loadTeam();
    }
  }, [open, tab, isStoreOwner]);

  if (!open) return null;

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAccount(true);
    setAccountMsg(null);
    setAccountErr(null);
    try {
      const parsedExpress = Math.max(0, Number(expressFee || 0));
      const parsedGstRate = Math.min(28, Math.max(0, Number(gstRate || 0)));

      const res = await apiFetch('/api/v1/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          name,
          phone,
          ...(isStoreOwner
            ? {
                storeName,
                upiId,
                storePhone,
                storeAddress,
              }
            : {}),
        }),
      });

      let nextTenant = res.tenant;
      if (isStoreOwner) {
        nextTenant = await apiFetch('/api/v1/store/profile', {
          method: 'PATCH',
          body: JSON.stringify({
            name: storeName,
            upiId,
            phone: storePhone,
            address: storeAddress,
            expressFee: Number.isNaN(parsedExpress) ? 40 : parsedExpress,
            gstEnabled,
            gstin: gstin.trim().toUpperCase(),
            gstRate: Number.isNaN(parsedGstRate) ? 18 : parsedGstRate,
            gstInclusive,
          }),
        });
      }

      onUpdated(res.user, nextTenant);
      const msg = isSuperAdmin
        ? 'Admin profile details updated.'
        : 'Account and store settings saved.';
      setAccountMsg(msg);
      toast.success('Profile Saved', msg);
    } catch (err: any) {
      const errMsg = err?.message || 'Could not save account details.';
      setAccountErr(errMsg);
      toast.error('Save Failed', errMsg);
    } finally {
      setSavingAccount(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdMsg(null);
    setPwdErr(null);
    if (newPassword !== confirmPassword) {
      const mismatch = 'New passwords do not match.';
      setPwdErr(mismatch);
      toast.error('Password Mismatch', mismatch);
      return;
    }
    setSavingPwd(true);
    try {
      await apiFetch('/api/v1/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      const msg = 'Your password has been updated.';
      setPwdMsg(msg);
      toast.success('Password Updated', msg);
    } catch (err: any) {
      const errMsg = err?.message || 'Could not update password.';
      setPwdErr(errMsg);
      toast.error('Password Update Failed', errMsg);
    } finally {
      setSavingPwd(false);
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddingStaff(true);
    setTeamError(null);
    try {
      const res = await apiFetch('/api/v1/auth/team', {
        method: 'POST',
        body: JSON.stringify({
          name: newStaffName,
          phone: newStaffPhone,
          password: newStaffPwd,
        }),
      });
      setSharedCredential({
        name: res.name,
        phone: res.phone,
        password: res.temporaryPassword,
      });
      toast.success('Staff Login Created', `${res.name} (${res.phone}) can now sign in.`);
      setNewStaffName('');
      setNewStaffPhone('');
      setNewStaffPwd('Staff@123');
      await loadTeam();
    } catch (err: any) {
      const errMsg = err?.message || 'Could not add staff account.';
      setTeamError(errMsg);
      toast.error('Could Not Add Staff', errMsg);
    } finally {
      setAddingStaff(false);
    }
  };

  const startEditMember = (member: any) => {
    setEditingMemberId(member.id);
    setEditName(member.name);
    setEditPhone(member.phone);
    setResetTargetMember(null);
    setConfirmDeleteMember(null);
    setTeamError(null);
  };

  const handleSaveEditMember = async (memberId: string) => {
    setSavingEdit(true);
    setTeamError(null);
    try {
      await apiFetch(`/api/v1/auth/team/${memberId}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: editName, phone: editPhone }),
      });
      setEditingMemberId(null);
      toast.success('Staff Updated', `${editName} (${editPhone}) saved.`);
      await loadTeam();
    } catch (err: any) {
      const errMsg = err?.message || 'Could not update staff details.';
      setTeamError(errMsg);
      toast.error('Update Failed', errMsg);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleActive = async (member: any) => {
    setBusyMemberId(member.id);
    setTeamError(null);
    try {
      const nextActive = !member.isActive;
      await apiFetch(`/api/v1/auth/team/${member.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: nextActive }),
      });
      toast.success(
        nextActive ? 'Staff Login Enabled' : 'Staff Login Disabled',
        `${member.name} is now ${nextActive ? 'active' : 'disabled'}.`,
      );
      await loadTeam();
    } catch (err: any) {
      const errMsg = err?.message || 'Could not update staff status.';
      setTeamError(errMsg);
      toast.error('Status Update Failed', errMsg);
    } finally {
      setBusyMemberId(null);
    }
  };

  const handleConfirmDeleteMember = async () => {
    if (!confirmDeleteMember) return;
    const member = confirmDeleteMember;
    setBusyMemberId(member.id);
    setTeamError(null);
    try {
      await apiFetch(`/api/v1/auth/team/${member.id}`, { method: 'DELETE' });
      if (editingMemberId === member.id) setEditingMemberId(null);
      if (resetTargetMember?.id === member.id) setResetTargetMember(null);
      setConfirmDeleteMember(null);
      toast.success('Staff Removed', `${member.name} (${member.phone}) removed.`);
      await loadTeam();
    } catch (err: any) {
      const errMsg = err?.message || 'Could not remove staff member.';
      setTeamError(errMsg);
      toast.error('Delete Failed', errMsg);
    } finally {
      setBusyMemberId(null);
    }
  };

  const handleSubmitResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTargetMember) return;
    setResettingPwd(true);
    setTeamError(null);
    try {
      const res = await apiFetch(`/api/v1/auth/team/${resetTargetMember.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ newPassword: resetPwdInput }),
      });
      setSharedCredential({
        name: res.name,
        phone: res.phone,
        password: res.newPassword,
      });
      toast.success('Staff Password Reset', `New password set for ${res.name}.`);
      setResetTargetMember(null);
      setResetPwdInput('Welcome@123');
    } catch (err: any) {
      const errMsg = err?.message || 'Failed to reset password.';
      setTeamError(errMsg);
      toast.error('Password Reset Failed', errMsg);
    } finally {
      setResettingPwd(false);
    }
  };

  const copyCredentials = async () => {
    if (!sharedCredential) return;
    const text = `VastraDesk Login for ${sharedCredential.name}\nMobile / Login ID: ${sharedCredential.phone}\nPassword: ${sharedCredential.password}\nPortal: https://vastradesk.co.in`;
    await navigator.clipboard.writeText(text).catch(() => {});
    setCopiedCred(true);
    toast.success('Credentials Copied', 'Ready to paste and share with your staff.');
    setTimeout(() => setCopiedCred(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-hidden shadow-2xl flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              {isSuperAdmin
                ? 'Admin Account Settings'
                : isStoreOwner
                  ? 'Account & Store Settings'
                  : 'My Account Settings'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {user?.name} · {isSuperAdmin ? 'SUPER ADMIN' : role}{' '}
              {tenant?.storeCode && !isSuperAdmin ? `· ${tenant.storeCode}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-6 pt-3 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('account')}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 inline-flex items-center gap-1.5 whitespace-nowrap transition ${
              tab === 'account'
                ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            {isStoreOwner ? 'Profile & Store Settings' : 'My Profile'}
          </button>

          <button
            type="button"
            onClick={() => setTab('password')}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 inline-flex items-center gap-1.5 whitespace-nowrap transition ${
              tab === 'password'
                ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            Change Password
          </button>

          {isStoreOwner && (
            <button
              type="button"
              onClick={() => setTab('team')}
              className={`px-4 py-2.5 text-xs font-semibold border-b-2 inline-flex items-center gap-1.5 whitespace-nowrap transition ${
                tab === 'team'
                  ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Staff Management
            </button>
          )}
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-5">
          {tab === 'account' && (
            <form onSubmit={handleSaveAccount} className="space-y-4">
              {accountMsg && (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-medium flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  {accountMsg}
                </div>
              )}
              {accountErr && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-medium">
                  {accountErr}
                </div>
              )}

              {isSuperAdmin && (
                <div className="rounded-2xl border border-indigo-200/80 dark:border-indigo-900 bg-indigo-50/50 dark:bg-indigo-950/30 p-3.5 flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2 font-semibold text-indigo-950 dark:text-indigo-200">
                    <Sparkles className="w-4 h-4 text-indigo-600 shrink-0" />
                    <span>Platform Super Admin Account (Not bound to any store plan)</span>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-bold shrink-0">
                    SUPER ADMIN
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Your Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Login Mobile Number
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className={`${INPUT_CLASS} tabular-nums`}
                  />
                </div>
              </div>

              {tenant && !isSuperAdmin && (
                <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-lg text-[11px] font-extrabold inline-flex items-center gap-1 ${planVisual.badgeClass}`}
                    >
                      {planVisual.emoji && <span>{planVisual.emoji}</span>}
                      <span>{effectivePlanTier === 'TRIAL' ? 'FREE TRIAL' : effectivePlanTier}</span>
                    </span>
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      Status: {effectiveSubStatus}
                    </span>
                  </div>
                  <span className="text-slate-500 tabular-nums">
                    WA Quota: <strong>{Number(defaultWaQuota).toLocaleString('en-IN')}/mo</strong>
                  </span>
                </div>
              )}

              {tenant && isStoreOwner && (
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-4">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                    <Store className="w-4 h-4" />
                    Store Details, Express Fee &amp; Optional GST
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Store Display Name
                      </label>
                      <input
                        type="text"
                        value={storeName}
                        onChange={(e) => setStoreName(e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Store UPI ID (for Customer QR)
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. freshclean@ybl or 9000142183@paytm"
                        value={upiId}
                        onChange={(e) => setUpiId(e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Express Service Fee (₹)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="1"
                        placeholder="40"
                        value={expressFee}
                        onChange={(e) => setExpressFee(e.target.value)}
                        className={`${INPUT_CLASS} tabular-nums`}
                      />
                      <p className="text-[11px] text-slate-400 mt-1">
                        Flat priority charge added when Express is selected (e.g. ₹30–₹50).
                      </p>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Store Address (Optional)
                      </label>
                      <input
                        type="text"
                        placeholder="Area, landmark, or city"
                        value={storeAddress}
                        onChange={(e) => setStoreAddress(e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>

                  {/* Optional GST Configuration */}
                  <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-3">
                    <label className="flex items-center justify-between gap-3 cursor-pointer">
                      <div>
                        <p className="text-xs font-semibold text-slate-900 dark:text-white">
                          Enable GST Billing (Optional)
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Turn on only if your store applies GST on customer bills and receipts.
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={gstEnabled}
                        onChange={(e) => setGstEnabled(e.target.checked)}
                        className="rounded border-slate-300 text-indigo-600"
                      />
                    </label>

                    {gstEnabled && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-200/70 dark:border-slate-700/70">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                            GSTIN (Optional)
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. 36AABCU9603R1ZM"
                            value={gstin}
                            onChange={(e) => setGstin(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs uppercase"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                            GST Rate (%)
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={28}
                            step="0.5"
                            value={gstRate}
                            onChange={(e) => setGstRate(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                            Tax Mode
                          </label>
                          <select
                            value={gstInclusive ? 'inclusive' : 'exclusive'}
                            onChange={(e) => setGstInclusive(e.target.value === 'inclusive')}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                          >
                            <option value="exclusive">Exclusive (Add GST on top)</option>
                            <option value="inclusive">Inclusive (GST inside rate)</option>
                          </select>
                        </div>
                      </div>
                    )}
                  </div>

                  {upiId.trim() && (
                    <UpiQrCode
                      upiId={upiId.trim()}
                      payeeName={storeName || 'VastraDesk Store'}
                      orderNumber="TEST-QR"
                      compact
                      showCopyButton={false}
                      label="Store UPI QR Preview"
                    />
                  )}
                </div>
              )}

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={savingAccount}
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60 transition"
                >
                  {savingAccount && <Loader2 className="w-4 h-4 animate-spin" />}
                  {savingAccount ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          )}

          {tab === 'password' && (
            <form onSubmit={handleChangePassword} className="space-y-4">
              {pwdMsg && (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 text-emerald-700 text-xs font-medium flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  {pwdMsg}
                </div>
              )}
              {pwdErr && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 text-rose-700 text-xs font-medium">
                  {pwdErr}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Current Password
                  </label>
                  <div className="relative">
                    <input
                      type={showCurrentPwd ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      placeholder="Enter your current password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      className={`${INPUT_CLASS} pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowCurrentPwd((prev) => !prev)}
                      aria-label={showCurrentPwd ? 'Hide current password' : 'Show current password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      {showCurrentPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    New Password
                  </label>
                  <div className="relative">
                    <input
                      type={showNewPwd ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      placeholder="Min. 6 characters"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className={`${INPUT_CLASS} pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPwd((prev) => !prev)}
                      aria-label={showNewPwd ? 'Hide new password' : 'Show new password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      {showNewPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Confirm New Password
                  </label>
                  <div className="relative">
                    <input
                      type={showConfirmPwd ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      placeholder="Re-enter new password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className={`${INPUT_CLASS} pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPwd((prev) => !prev)}
                      aria-label={showConfirmPwd ? 'Hide confirm password' : 'Show confirm password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      {showConfirmPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-between gap-4 border-t border-slate-100 dark:border-slate-800">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Use at least 6 characters. Changes apply immediately to your next sign-in.
                </p>
                <button
                  type="submit"
                  disabled={savingPwd}
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center gap-2 shrink-0 disabled:opacity-60 transition"
                >
                  {savingPwd && <Loader2 className="w-4 h-4 animate-spin" />}
                  {savingPwd ? 'Updating...' : 'Update Password'}
                </button>
              </div>
            </form>
          )}

          {tab === 'team' && isStoreOwner && (
            <div className="space-y-5">
              {teamError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 text-rose-700 text-xs font-medium">
                  {teamError}
                </div>
              )}

              {sharedCredential && (
                <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                      Login Credentials Ready for {sharedCredential.name}
                    </p>
                    <p className="text-xs text-emerald-700 dark:text-emerald-300 mt-0.5 tabular-nums">
                      Mobile / Login ID: <strong>{sharedCredential.phone}</strong> · Password:{' '}
                      <strong>{sharedCredential.password}</strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={copyCredentials}
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                  >
                    {copiedCred ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedCred ? 'Copied!' : 'Copy & Share'}
                  </button>
                </div>
              )}

              <form
                onSubmit={handleAddStaff}
                className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-3"
              >
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <UserPlus className="w-4 h-4 text-indigo-600" />
                  Add Counter Staff Member
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    required
                    placeholder="Staff Full Name"
                    value={newStaffName}
                    onChange={(e) => setNewStaffName(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                  <input
                    type="tel"
                    required
                    maxLength={10}
                    placeholder="10-digit Mobile"
                    value={newStaffPhone}
                    onChange={(e) => setNewStaffPhone(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs tabular-nums"
                  />
                  <input
                    type="text"
                    required
                    minLength={6}
                    placeholder="Initial Password"
                    value={newStaffPwd}
                    onChange={(e) => setNewStaffPwd(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={addingStaff}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
                  >
                    {addingStaff && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    {addingStaff ? 'Creating Staff Login...' : 'Create Staff Login'}
                  </button>
                </div>
              </form>

              {resetTargetMember && (
                <form
                  onSubmit={handleSubmitResetPassword}
                  className="p-4 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-indigo-950 dark:text-indigo-200 tabular-nums">
                      Set New Password for {resetTargetMember.name} ({resetTargetMember.phone})
                    </p>
                    <button
                      type="button"
                      onClick={() => setResetTargetMember(null)}
                      className="text-xs text-slate-500 hover:text-slate-800"
                    >
                      Cancel
                    </button>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      required
                      minLength={6}
                      placeholder="Enter new password (min 6 chars)"
                      value={resetPwdInput}
                      onChange={(e) => setResetPwdInput(e.target.value)}
                      className="flex-1 px-3.5 py-2 rounded-xl border border-indigo-200 dark:border-indigo-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                    />
                    <button
                      type="submit"
                      disabled={resettingPwd}
                      className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
                    >
                      {resettingPwd && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      {resettingPwd ? 'Saving...' : 'Save New Password'}
                    </button>
                  </div>
                </form>
              )}

              {confirmDeleteMember && (
                <div className="p-4 rounded-2xl bg-rose-50/80 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs tabular-nums">
                    <p className="font-bold text-rose-900 dark:text-rose-200">
                      Remove staff member "{confirmDeleteMember.name}" ({confirmDeleteMember.phone})?
                    </p>
                    <p className="text-rose-700 dark:text-rose-300 mt-0.5">
                      They will immediately lose counter login access.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busyMemberId === confirmDeleteMember.id}
                      onClick={() => setConfirmDeleteMember(null)}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={busyMemberId === confirmDeleteMember.id}
                      onClick={handleConfirmDeleteMember}
                      className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1"
                    >
                      {busyMemberId === confirmDeleteMember.id && (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      )}
                      Remove
                    </button>
                  </div>
                </div>
              )}

              {loadingTeam ? (
                <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                  Loading staff accounts...
                </div>
              ) : team.length === 0 ? (
                <div className="p-8 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-center">
                  <p className="text-sm font-semibold text-slate-800 dark:text-white">
                    No counter staff added yet
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Add your counter staff above so they can create bills and manage racks without accessing owner reports.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden">
                  {team.map((member) => {
                    const isEditing = editingMemberId === member.id;
                    const isBusy = busyMemberId === member.id;

                    return (
                      <div
                        key={member.id}
                        className="px-4 py-3.5 bg-white dark:bg-slate-900 space-y-2.5"
                      >
                        {isEditing ? (
                          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                            <input
                              type="text"
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                              placeholder="Staff Name"
                              className="flex-1 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
                            />
                            <input
                              type="tel"
                              maxLength={10}
                              value={editPhone}
                              onChange={(e) => setEditPhone(e.target.value)}
                              placeholder="10-digit Mobile"
                              className="w-full sm:w-36 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold tabular-nums"
                            />
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={savingEdit}
                                onClick={() => handleSaveEditMember(member.id)}
                                className="px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold inline-flex items-center gap-1"
                              >
                                {savingEdit && <Loader2 className="w-3 h-3 animate-spin" />}
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingMemberId(null)}
                                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                              <div className="flex items-center gap-2">
                                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                                  {member.name}
                                </p>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                    member.isActive
                                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                                  }`}
                                >
                                  {member.isActive ? 'Active' : 'Disabled'}
                                </span>
                              </div>
                              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                                Login Mobile: <strong>{member.phone}</strong>
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => {
                                  setResetTargetMember(member);
                                  setResetPwdInput('Welcome@123');
                                  setEditingMemberId(null);
                                  setConfirmDeleteMember(null);
                                }}
                                className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
                                title="Reset Staff Password"
                              >
                                <KeyRound className="w-3.5 h-3.5 text-indigo-600" />
                                Reset Password
                              </button>

                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => startEditMember(member)}
                                className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                                title="Edit Name or Mobile"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>

                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleToggleActive(member)}
                                className={`p-1.5 rounded-xl border ${
                                  member.isActive
                                    ? 'border-amber-200 text-amber-600 hover:bg-amber-50'
                                    : 'border-emerald-200 text-emerald-600 hover:bg-emerald-50'
                                }`}
                                title={member.isActive ? 'Disable Staff Login' : 'Enable Staff Login'}
                              >
                                {isBusy ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Power className="w-3.5 h-3.5" />
                                )}
                              </button>

                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => {
                                  setConfirmDeleteMember(member);
                                  setResetTargetMember(null);
                                  setEditingMemberId(null);
                                }}
                                className="p-1.5 rounded-xl border border-rose-200 dark:border-rose-900/60 text-rose-600 hover:bg-rose-50"
                                title="Delete Staff Member"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};