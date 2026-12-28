import React, { useEffect, useState } from 'react';
import {
  X,
  Pencil,
  MessageCircle,
  Send,
  KeyRound,
  Power,
  Trash2,
  Loader2,
  ExternalLink,
  CalendarClock,
} from 'lucide-react';
import { getStorePlanSummary } from '../../lib/planTierTheme';
import {
  type AdminBillingCycle,
  type AdminPlanTier,
  PLAN_PRESETS,
  formatPlanPriceBadge,
  formatShortDate,
} from './types';

interface StoreInspectorDrawerProps {
  owner: any | null;
  startInEditMode: boolean;
  startInRenewMode?: boolean;
  savingOwnerEdit: boolean;
  savingSubscription?: boolean;
  switchingStore?: boolean;
  onClose: () => void;
  onSaveEdit: (
    ownerId: string,
    payload: {
      storeName?: string;
      upiId?: string;
      name: string;
      phone: string;
      username: string;
      tenantId?: string | null;
      address?: string;
      servicePincodes?: string;
      pickupEnabled?: boolean;
    },
  ) => Promise<boolean>;
  onUpdateSubscription?: (
    owner: any,
    payload: {
      planTier: AdminPlanTier;
      billingCycle: AdminBillingCycle;
      extendDays?: number;
      notes?: string;
    },
  ) => Promise<boolean>;
  onOpenStorePortal?: (owner: any) => void;
  onOpenQuota: (owner: any) => void;
  onNewCode: (owner: any) => void;
  onResetPassword: (owner: any) => void;
  onToggleActive: (owner: any) => void;
  onOpenDelete: (owner: any) => void;
}

export const StoreInspectorDrawer: React.FC<StoreInspectorDrawerProps> = ({
  owner,
  startInEditMode,
  startInRenewMode = false,
  savingOwnerEdit,
  savingSubscription = false,
  switchingStore = false,
  onClose,
  onSaveEdit,
  onUpdateSubscription,
  onOpenStorePortal,
  onOpenQuota,
  onNewCode,
  onResetPassword,
  onToggleActive,
  onOpenDelete,
}) => {
  const [editing, setEditing] = useState(startInEditMode);
  const [editStoreName, setEditStoreName] = useState('');
  const [editUpiId, setEditUpiId] = useState('');
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editServicePincodes, setEditServicePincodes] = useState('');
  const [editPickupEnabled, setEditPickupEnabled] = useState(false);

  const [subOpen, setSubOpen] = useState(false);
  const [subTier, setSubTier] = useState<AdminPlanTier>('TRIAL');
  const [subCycle, setSubCycle] = useState<AdminBillingCycle>('MONTHLY');
  const [subExtendDays, setSubExtendDays] = useState<number>(30);
  const [subNotes, setSubNotes] = useState('');

  useEffect(() => {
    if (!owner) return;
    setEditing(startInEditMode);
    setSubOpen(!startInEditMode && startInRenewMode);
    setEditStoreName(owner.storeName || '');
    setEditUpiId(owner.upiVpa || owner.upiId || '');
    setEditName(owner.name || '');
    setEditPhone(owner.phone || '');
    setEditUsername(owner.username || '');
    setEditAddress(owner.address || '');
    setEditServicePincodes(
      Array.isArray(owner.servicePincodes) ? owner.servicePincodes.join(', ') : '',
    );
    setEditPickupEnabled(Boolean(owner.pickupEnabled));
    const currentTier = String(owner.planTier || 'TRIAL').toUpperCase();
    setSubTier(
      currentTier === 'STARTER' || currentTier === 'GROWTH' || currentTier === 'PRO'
        ? currentTier
        : 'TRIAL',
    );
    const currentCycle = String(owner.billingCycle || 'MONTHLY').toUpperCase();
    setSubCycle(currentCycle === 'ANNUAL' ? 'ANNUAL' : 'MONTHLY');
    setSubExtendDays(currentCycle === 'ANNUAL' ? 365 : 30);
    setSubNotes('');
  }, [owner, startInEditMode, startInRenewMode]);

  if (!owner) return null;

  const plan = getStorePlanSummary(owner);

  const handleSave = async () => {
    const ok = await onSaveEdit(owner.id, {
      storeName: editStoreName,
      upiId: editUpiId,
      name: editName,
      phone: editPhone,
      username: editUsername,
      tenantId: owner.tenantId,
      address: editAddress,
      servicePincodes: editServicePincodes,
      pickupEnabled: editPickupEnabled,
    });
    if (ok) setEditing(false);
  };

  const handleSaveSubscription = async () => {
    if (!onUpdateSubscription) return;
    const ok = await onUpdateSubscription(owner, {
      planTier: subTier,
      billingCycle: subCycle,
      extendDays: subExtendDays > 0 ? subExtendDays : undefined,
      notes: subNotes,
    });
    if (ok) setSubOpen(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Manage ${owner.storeName}`}
      className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-[1px] flex justify-end"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 w-full max-w-md h-full shadow-2xl border-l border-slate-200 dark:border-slate-800 flex flex-col"
      >
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                {owner.storeName}
              </h3>
              <span className="px-2 py-0.5 rounded bg-slate-100 text-[11px] font-bold text-slate-700">
                {owner.storeCode}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {owner.name} · {owner.phone}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close inspector"
            className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5 text-xs tabular-nums">
          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-800/40 p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Plan</span>
              <span className={`px-2 py-0.5 rounded-md font-bold ${plan.visual.badgeClass}`}>
                {plan.visual.shortLabel}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Registered</span>
              <span className="font-bold">
                {formatShortDate(owner.createdAt || owner.tenant?.createdAt)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Renewal / End</span>
              <span className="font-bold">{formatShortDate(plan.endsAt)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Orders</span>
              <span className="font-bold">{owner.ordersCount ?? 0}</span>
            </div>
            <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/70 space-y-1.5">
              <div className="flex items-start justify-between gap-3">
                <span className="text-slate-500 shrink-0">Address</span>
                <span className="font-semibold text-right text-slate-800 dark:text-slate-200">
                  {owner.address || '—'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Pickup Pincodes</span>
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  {Array.isArray(owner.servicePincodes) && owner.servicePincodes.length > 0
                    ? owner.servicePincodes.join(', ')
                    : '—'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Store UPI ID</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {owner.upiVpa || owner.upiId || '—'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Doorstep Pickup</span>
                <span
                  className={`px-2 py-0.5 rounded-md font-bold ${
                    owner.pickupEnabled
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {owner.pickupEnabled ? 'Enabled' : 'Disabled'}
                </span>
              </div>
            </div>
          </div>

          {editing ? (
            <div className="space-y-3 rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4">
              <p className="font-extrabold text-[#4338CA]">Edit Store &amp; Owner Details</p>
              <input
                type="text"
                value={editStoreName}
                onChange={(e) => setEditStoreName(e.target.value)}
                placeholder="Store Name"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900"
              />
              <input
                type="text"
                value={editUpiId}
                onChange={(e) => setEditUpiId(e.target.value)}
                placeholder="Store UPI ID (e.g. store@upi)"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900"
              />
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                placeholder="Owner Name"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900"
              />
              <input
                type="text"
                value={editUsername}
                onChange={(e) => setEditUsername(e.target.value)}
                placeholder="Username"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900"
              />
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={editPhone}
                onChange={(e) =>
                  setEditPhone(e.target.value.replace(/\D/g, '').slice(-10))
                }
                placeholder="10-digit Mobile"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 tabular-nums"
              />
              <input
                type="text"
                value={editAddress}
                onChange={(e) => setEditAddress(e.target.value)}
                placeholder="Store Address"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900"
              />
              <input
                type="text"
                value={editServicePincodes}
                onChange={(e) => setEditServicePincodes(e.target.value)}
                placeholder="Service Pincodes (e.g. 500090, 500072)"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 tabular-nums"
              />
              <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2 cursor-pointer">
                <span className="font-semibold text-slate-700">Enable Doorstep Pickup</span>
                <input
                  type="checkbox"
                  checked={editPickupEnabled}
                  onChange={(e) => setEditPickupEnabled(e.target.checked)}
                  className="w-4 h-4 accent-[#4F46E5] rounded"
                />
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={savingOwnerEdit}
                  onClick={() => void handleSave()}
                  className="px-3.5 py-2 rounded-xl bg-[#4F46E5] text-white font-bold inline-flex items-center gap-1"
                >
                  {savingOwnerEdit && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white font-semibold"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : subOpen && onUpdateSubscription ? (
            <div className="space-y-3 rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4">
              <div className="flex items-center justify-between">
                <p className="font-extrabold text-[#4338CA]">Plan &amp; Renewal</p>
                <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[10px]">
                  {(['MONTHLY', 'ANNUAL'] as AdminBillingCycle[]).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => {
                        setSubCycle(c);
                        setSubExtendDays(c === 'ANNUAL' ? 365 : 30);
                      }}
                      className={`px-2 py-1 rounded font-bold ${
                        subCycle === c ? 'bg-[#4F46E5] text-white' : 'text-slate-600'
                      }`}
                    >
                      {c === 'ANNUAL' ? 'Annual' : 'Monthly'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {(['TRIAL', 'STARTER', 'GROWTH', 'PRO'] as AdminPlanTier[]).map((t) => {
                  const p = PLAN_PRESETS[t];
                  const active = subTier === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setSubTier(t)}
                      className={`p-2.5 rounded-xl border text-left transition ${
                        active
                          ? 'border-[#4F46E5] bg-white ring-1 ring-[#4F46E5]'
                          : 'border-slate-200 bg-white/80 hover:bg-white'
                      }`}
                    >
                      <p className="font-extrabold text-slate-900">{p.name}</p>
                      <p className="text-[10px] font-bold text-[#4F46E5]">
                        {formatPlanPriceBadge(t, subCycle)}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-1">
                <span className="font-semibold text-slate-700">Extend Validity (days)</span>
                <div className="flex items-center gap-1.5">
                  {[0, 30, 90, 365].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setSubExtendDays(d)}
                      className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold ${
                        subExtendDays === d
                          ? 'bg-[#4F46E5] text-white border-[#4F46E5]'
                          : 'bg-white border-slate-200 text-slate-700'
                      }`}
                    >
                      {d === 0 ? 'Keep Date' : `+${d}d`}
                    </button>
                  ))}
                </div>
              </div>

              <input
                type="text"
                value={subNotes}
                onChange={(e) => setSubNotes(e.target.value)}
                placeholder="Payment / renewal note (optional)"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900"
              />

              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={savingSubscription}
                  onClick={() => void handleSaveSubscription()}
                  className="px-3.5 py-2 rounded-xl bg-[#4F46E5] text-white font-bold inline-flex items-center gap-1 disabled:opacity-60"
                >
                  {savingSubscription && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Apply Plan
                </button>
                <button
                  type="button"
                  onClick={() => setSubOpen(false)}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white font-semibold"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {onOpenStorePortal && owner.tenantId && (
                <button
                  type="button"
                  disabled={switchingStore}
                  onClick={() => onOpenStorePortal(owner)}
                  className="w-full mb-2 px-3.5 py-2.5 rounded-xl bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 text-white font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-60 transition"
                >
                  {switchingStore ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ExternalLink className="w-3.5 h-3.5" />
                  )}
                  <span>Open Store Portal</span>
                </button>
              )}

              <p className="font-extrabold text-slate-900 dark:text-white">Account Controls</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 font-bold inline-flex items-center justify-center gap-1.5 hover:bg-slate-50"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Edit Store</span>
                </button>
                {onUpdateSubscription && (
                  <button
                    type="button"
                    onClick={() => setSubOpen(true)}
                    className="px-3 py-2.5 rounded-xl border border-indigo-200 bg-indigo-50/60 text-[#4338CA] font-bold inline-flex items-center justify-center gap-1.5 hover:bg-indigo-100/70"
                  >
                    <CalendarClock className="w-3.5 h-3.5" />
                    <span>Plan &amp; Renew</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onOpenQuota(owner)}
                  className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 font-bold inline-flex items-center justify-center gap-1.5 hover:bg-slate-50"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>WA Quota</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNewCode(owner)}
                  className="px-3 py-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 text-emerald-800 font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>New Code</span>
                </button>
                <button
                  type="button"
                  onClick={() => onResetPassword(owner)}
                  className="col-span-2 px-3 py-2.5 rounded-xl bg-[#4F46E5] text-white font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Reset Password</span>
                </button>
              </div>

              <div className="pt-3 space-y-2">
                <button
                  type="button"
                  onClick={() => onToggleActive(owner)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-amber-200 bg-amber-50/70 text-amber-800 font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <Power className="w-3.5 h-3.5" />
                  <span>{owner.isActive ? 'Suspend Store Login' : 'Restore Store Login'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenDelete(owner)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-rose-200 bg-rose-50/70 text-rose-700 font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Store &amp; Owner Permanently</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
