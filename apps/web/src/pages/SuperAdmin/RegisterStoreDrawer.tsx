import React, { useState } from 'react';
import { X, Hash, Plus, Loader2 } from 'lucide-react';
import {
  type AdminBillingCycle,
  type AdminPlanTier,
  PLAN_PRESETS,
  formatPlanPriceBadge,
} from './types';

interface RegisterStoreDrawerProps {
  open: boolean;
  creating: boolean;
  nextAutoStoreCode: string;
  onClose: () => void;
  onSubmit: (payload: {
    storeName: string;
    address: string;
    pincode: string;
    servicePincodes: string;
    pickupEnabled: boolean;
    ownerName: string;
    ownerUsername: string;
    ownerPhone: string;
    ownerAadhaar: string;
    ownerPassword: string;
    upiId: string;
    planTier: AdminPlanTier;
    billingCycle: AdminBillingCycle;
    subscriptionNotes: string;
  }) => Promise<boolean>;
}

export const RegisterStoreDrawer: React.FC<RegisterStoreDrawerProps> = ({
  open,
  creating,
  nextAutoStoreCode,
  onClose,
  onSubmit,
}) => {
  const [storeName, setStoreName] = useState('');
  const [address, setAddress] = useState('');
  const [pincode, setPincode] = useState('');
  const [servicePincodes, setServicePincodes] = useState('');
  const [pickupEnabled, setPickupEnabled] = useState(true);
  const [ownerName, setOwnerName] = useState('');
  const [ownerUsername, setOwnerUsername] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [ownerAadhaar, setOwnerAadhaar] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('Owner@123');
  const [upiId, setUpiId] = useState('');
  const [planTier, setPlanTier] = useState<AdminPlanTier>('TRIAL');
  const [billingCycle, setBillingCycle] = useState<AdminBillingCycle>('MONTHLY');
  const [subscriptionNotes, setSubscriptionNotes] = useState('');

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await onSubmit({
      storeName,
      address,
      pincode,
      servicePincodes,
      pickupEnabled,
      ownerName,
      ownerUsername,
      ownerPhone,
      ownerAadhaar,
      ownerPassword,
      upiId,
      planTier,
      billingCycle,
      subscriptionNotes,
    });
    if (ok) {
      setStoreName('');
      setAddress('');
      setPincode('');
      setServicePincodes('');
      setPickupEnabled(true);
      setOwnerName('');
      setOwnerUsername('');
      setOwnerPhone('');
      setOwnerAadhaar('');
      setOwnerPassword('Owner@123');
      setUpiId('');
      setPlanTier('TRIAL');
      setBillingCycle('MONTHLY');
      setSubscriptionNotes('');
      onClose();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Register New Store and Owner"
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[2px] flex justify-end"
      onClick={() => {
        if (!creating) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 w-full max-w-xl h-full shadow-2xl border-l border-slate-200 dark:border-slate-800 flex flex-col"
      >
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              Register New Store &amp; Owner
            </h2>
            <p className="text-xs text-slate-500">
              Set up a new store profile and administrator account
            </p>
          </div>
          <button
            type="button"
            disabled={creating}
            onClick={onClose}
            aria-label="Close registration drawer"
            className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6 text-xs">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-slate-900 dark:text-white">1. Store Identity</h3>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-50 text-[#4338CA] text-[11px] font-bold tabular-nums">
                <Hash className="w-3 h-3" />
                Auto Store Code: {nextAutoStoreCode}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">Store Name</span>
                <input
                  type="text"
                  required
                  placeholder="e.g. Shiva Cleaners"
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">Store UPI ID</span>
                <input
                  type="text"
                  placeholder="store@upi"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800"
                />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  Store Address
                </span>
                <input
                  type="text"
                  required
                  placeholder="Shop No., Street, Landmark, Area, City"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  Store Pincode (6-digit)
                </span>
                <input
                  type="text"
                  required
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  placeholder="e.g. 500090"
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  Extra Pickup Pincodes (optional)
                </span>
                <input
                  type="text"
                  placeholder="e.g. 500072, 500049"
                  value={servicePincodes}
                  onChange={(e) => setServicePincodes(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 tabular-nums"
                />
              </label>
              <label className="sm:col-span-2 flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 px-3.5 py-2.5 cursor-pointer">
                <div>
                  <span className="font-semibold text-slate-800 dark:text-slate-200 block">
                    Enable Doorstep Pickup &amp; Drop
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Show this store in public pincode search (/pickup) &amp; booking link
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={pickupEnabled}
                  onChange={(e) => setPickupEnabled(e.target.checked)}
                  className="w-4 h-4 accent-[#4F46E5] rounded shrink-0"
                />
              </label>
            </div>
          </div>

          <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            <h3 className="font-extrabold text-slate-900 dark:text-white">2. Store Owner Details</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">Full Name</span>
                <input
                  type="text"
                  required
                  placeholder="Owner full name"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">10-digit Mobile</span>
                <input
                  type="tel"
                  inputMode="numeric"
                  required
                  maxLength={10}
                  placeholder="9876543210"
                  value={ownerPhone}
                  onChange={(e) =>
                    setOwnerPhone(e.target.value.replace(/\D/g, '').slice(-10))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">Owner Username</span>
                <input
                  type="text"
                  placeholder="optional login handle"
                  value={ownerUsername}
                  onChange={(e) => setOwnerUsername(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">Temporary Password</span>
                <input
                  type="text"
                  required
                  minLength={6}
                  value={ownerPassword}
                  onChange={(e) => setOwnerPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800"
                />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  KYC Verification ID (optional)
                </span>
                <input
                  type="password"
                  autoComplete="off"
                  placeholder="[Aadhaar Redacted] — enter only if required for KYC"
                  value={ownerAadhaar}
                  onChange={(e) =>
                    setOwnerAadhaar(e.target.value.replace(/\D/g, '').slice(0, 12))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 tabular-nums"
                />
              </label>
            </div>
          </div>

          <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-extrabold text-slate-900 dark:text-white">3. Plan &amp; Subscription</h3>
              <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setBillingCycle('MONTHLY')}
                  className={`px-2.5 py-1 rounded-md font-bold ${
                    billingCycle === 'MONTHLY'
                      ? 'bg-[#4F46E5] text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Monthly (30d)
                </button>
                <button
                  type="button"
                  onClick={() => setBillingCycle('ANNUAL')}
                  className={`px-2.5 py-1 rounded-md font-bold ${
                    billingCycle === 'ANNUAL'
                      ? 'bg-[#4F46E5] text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Annual (365d)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {(['TRIAL', 'STARTER', 'GROWTH', 'PRO'] as AdminPlanTier[]).map((tier) => {
                const info = PLAN_PRESETS[tier];
                const selected = planTier === tier;
                return (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => setPlanTier(tier)}
                    className={`p-3 rounded-xl border text-left transition ${
                      selected
                        ? 'border-[#4F46E5] bg-indigo-50/70 dark:bg-indigo-950/50 ring-1 ring-[#4F46E5]'
                        : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-extrabold text-slate-900 dark:text-white">
                        {info.name}
                      </span>
                      <span className="text-[11px] font-bold text-[#4F46E5] tabular-nums">
                        {formatPlanPriceBadge(tier, billingCycle)}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                      {info.waQuotaMonthly.toLocaleString('en-IN')} WA · {info.staffLabel}
                    </p>
                  </button>
                );
              })}
            </div>

            <label className="space-y-1 block">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                Subscription / Payment Notes
              </span>
              <input
                type="text"
                placeholder="Optional invoice or referral note"
                value={subscriptionNotes}
                onChange={(e) => setSubscriptionNotes(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800"
              />
            </label>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5 bg-[#F8FAFC] dark:bg-slate-900">
          <button
            type="button"
            disabled={creating}
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={creating}
            className="px-4 py-2.5 rounded-xl bg-[#4F46E5] hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
          >
            {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            <span>{creating ? 'Registering...' : 'Register Store & Generate Code'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
