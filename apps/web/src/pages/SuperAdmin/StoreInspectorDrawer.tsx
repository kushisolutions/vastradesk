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
} from 'lucide-react';
import { getStorePlanSummary } from '../../lib/planTierTheme';
import { formatShortDate } from './types';

interface StoreInspectorDrawerProps {
  owner: any | null;
  startInEditMode: boolean;
  savingOwnerEdit: boolean;
  onClose: () => void;
  onSaveEdit: (
    ownerId: string,
    payload: {
      name: string;
      phone: string;
      username: string;
      tenantId?: string | null;
      address?: string;
      servicePincodes?: string;
      pickupEnabled?: boolean;
    },
  ) => Promise<boolean>;
  onOpenQuota: (owner: any) => void;
  onNewCode: (owner: any) => void;
  onResetPassword: (owner: any) => void;
  onToggleActive: (owner: any) => void;
  onOpenDelete: (owner: any) => void;
}

export const StoreInspectorDrawer: React.FC<StoreInspectorDrawerProps> = ({
  owner,
  startInEditMode,
  savingOwnerEdit,
  onClose,
  onSaveEdit,
  onOpenQuota,
  onNewCode,
  onResetPassword,
  onToggleActive,
  onOpenDelete,
}) => {
  const [editing, setEditing] = useState(startInEditMode);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editServicePincodes, setEditServicePincodes] = useState('');
  const [editPickupEnabled, setEditPickupEnabled] = useState(false);

  useEffect(() => {
    if (!owner) return;
    setEditing(startInEditMode);
    setEditName(owner.name || '');
    setEditPhone(owner.phone || '');
    setEditUsername(owner.username || '');
    setEditAddress(owner.address || '');
    setEditServicePincodes(
      Array.isArray(owner.servicePincodes) ? owner.servicePincodes.join(', ') : '',
    );
    setEditPickupEnabled(Boolean(owner.pickupEnabled));
  }, [owner, startInEditMode]);

  if (!owner) return null;

  const plan = getStorePlanSummary(owner);

  const handleSave = async () => {
    const ok = await onSaveEdit(owner.id, {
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
                maxLength={10}
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                placeholder="Mobile"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900"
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
          ) : (
            <div className="space-y-2">
              <p className="font-extrabold text-slate-900 dark:text-white">Account Controls</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 font-bold inline-flex items-center justify-center gap-1.5 hover:bg-slate-50"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Edit Owner</span>
                </button>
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
                  className="px-3 py-2.5 rounded-xl bg-[#4F46E5] text-white font-bold inline-flex items-center justify-center gap-1.5"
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
