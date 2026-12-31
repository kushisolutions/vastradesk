import React, { useEffect, useState } from 'react';
import {
  X,
  User,
  Lock,
  Users,
  KeyRound,
  Pencil,
  Power,
  Trash2,
  CheckCircle2,
  Loader2,
  UserPlus,
} from 'lucide-react';
import { apiFetch } from '../lib/apiClient';
import { UpiQrCode } from './UpiQrCode';
import { toast } from './Toast';

interface AccountSettingsModalProps {
  open: boolean;
  onClose: () => void;
  user: any;
  tenant: any;
  onTenantUpdated?: (updatedTenant: any) => void;
}

type SettingsTab = 'PROFILE' | 'PASSWORD' | 'STAFF';

export const AccountSettingsModal: React.FC<AccountSettingsModalProps> = ({
  open,
  onClose,
  user,
  tenant,
  onTenantUpdated,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>('PROFILE');

  // Profile & Store settings
  const [fullName, setFullName] = useState(user?.name || '');
  const [loginPhone, setLoginPhone] = useState(user?.phone || '');
  const [storeName, setStoreName] = useState(tenant?.name || '');
  const [upiId, setUpiId] = useState(tenant?.upiId || '');
  const [expressFee, setExpressFee] = useState(String(tenant?.expressFee ?? 40));
  const [storeAddress, setStoreAddress] = useState(tenant?.address || '');
  const [gstEnabled, setGstEnabled] = useState(Boolean(tenant?.gstEnabled));
  const [savingProfile, setSavingProfile] = useState(false);

  // Change password
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  // Staff management
  const [staffList, setStaffList] = useState<any[]>([]);
  const [loadingStaff, setLoadingStaff] = useState(false);
  const [staffName, setStaffName] = useState('');
  const [staffPhone, setStaffPhone] = useState('');
  const [staffPassword, setStaffPassword] = useState('Staff@123');
  const [creatingStaff, setCreatingStaff] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFullName(user?.name || '');
    setLoginPhone(user?.phone || '');
    setStoreName(tenant?.name || '');
    setUpiId(tenant?.upiId || '');
    setExpressFee(String(tenant?.expressFee ?? 40));
    setStoreAddress(tenant?.address || '');
    setGstEnabled(Boolean(tenant?.gstEnabled));
  }, [open, user, tenant]);

  useEffect(() => {
    if (!open || activeTab !== 'STAFF') return;
    setLoadingStaff(true);
    apiFetch('/api/v1/store/staff')
      .then((res) => {
        const list = Array.isArray(res) ? res : res?.staff || res?.data || [];
        setStaffList(list);
      })
      .catch(() => setStaffList([]))
      .finally(() => setLoadingStaff(false));
  }, [open, activeTab]);

  if (!open) return null;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const updated = await apiFetch('/api/v1/store/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          ownerName: fullName.trim(),
          name: storeName.trim(),
          upiId: upiId.trim(),
          expressFee: Math.max(0, Number(expressFee) || 0),
          address: storeAddress.trim(),
          gstEnabled,
        }),
      });

      onTenantUpdated?.({
        ...tenant,
        ...(updated?.tenant || updated || {}),
        name: storeName.trim(),
        upiId: upiId.trim(),
        expressFee: Math.max(0, Number(expressFee) || 0),
        address: storeAddress.trim(),
        gstEnabled,
      });

      toast.success('Settings Saved', 'Store profile, UPI QR, and billing rules updated.');
    } catch (err: any) {
      toast.error('Save Failed', err?.message || 'Could not update settings.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPassword(true);
    try {
      await apiFetch('/api/v1/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      toast.success('Password Updated', 'Your password has been changed.');
    } catch (err: any) {
      toast.error('Update Failed', err?.message || 'Could not change password.');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    const digits = staffPhone.replace(/\D/g, '').slice(0, 10);
    if (!staffName.trim() || digits.length < 10) {
      toast.error('Invalid Details', 'Enter staff name and a 10-digit mobile number.');
      return;
    }

    setCreatingStaff(true);
    try {
      const created = await apiFetch('/api/v1/store/staff', {
        method: 'POST',
        body: JSON.stringify({
          name: staffName.trim(),
          phone: digits,
          password: staffPassword || 'Staff@123',
        }),
      });
      const member = created?.staff || created;
      setStaffList((prev) => [member, ...prev]);
      setStaffName('');
      setStaffPhone('');
      toast.success('Staff Created', `${member?.name || 'Staff'} can now log in.`);
    } catch (err: any) {
      toast.error('Could Not Add Staff', err?.message || 'Please try again.');
    } finally {
      setCreatingStaff(false);
    }
  };

  const handleResetStaffPassword = async (member: any) => {
    try {
      await apiFetch(`/api/v1/store/staff/${member.id}/reset-password`, {
        method: 'POST',
      });
      toast.success('Password Reset', `Temporary password sent/reset for ${member.name}.`);
    } catch (err: any) {
      toast.error('Reset Failed', err?.message || 'Could not reset password.');
    }
  };

  const handleToggleStaffActive = async (member: any) => {
    const nextActive = member.isActive === false;
    try {
      await apiFetch(`/api/v1/store/staff/${member.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: nextActive }),
      });
      setStaffList((prev) =>
        prev.map((s) => (s.id === member.id ? { ...s, isActive: nextActive } : s)),
      );
      toast.success(
        nextActive ? 'Staff Activated' : 'Staff Deactivated',
        `${member.name} status updated.`,
      );
    } catch (err: any) {
      toast.error('Update Failed', err?.message || 'Could not update staff status.');
    }
  };

  const handleDeleteStaff = async (member: any) => {
    try {
      await apiFetch(`/api/v1/store/staff/${member.id}`, {
        method: 'DELETE',
      });
      setStaffList((prev) => prev.filter((s) => s.id !== member.id));
      toast.success('Staff Removed', `${member.name} removed from store.`);
    } catch (err: any) {
      toast.error('Remove Failed', err?.message || 'Could not delete staff member.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-2xl w-full p-6 sm:p-7 shadow-2xl space-y-5 my-auto">
        {/* Top Modal Header */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
              Account &amp; Store Settings
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {user?.name || 'Owner'} · {user?.role || 'OWNER'} · {tenant?.code || 'ST01'}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            aria-label="Close settings modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Settings Tabs */}
        <div className="flex items-center gap-6 border-b border-slate-100 dark:border-slate-800 text-xs font-semibold overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('PROFILE')}
            className={`pb-3 inline-flex items-center gap-1.5 border-b-2 whitespace-nowrap transition ${
              activeTab === 'PROFILE'
                ? 'border-indigo-600 text-indigo-700 dark:text-indigo-300'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>Profile &amp; Store Settings</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('PASSWORD')}
            className={`pb-3 inline-flex items-center gap-1.5 border-b-2 whitespace-nowrap transition ${
              activeTab === 'PASSWORD'
                ? 'border-indigo-600 text-indigo-700 dark:text-indigo-300'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Change Password</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('STAFF')}
            className={`pb-3 inline-flex items-center gap-1.5 border-b-2 whitespace-nowrap transition ${
              activeTab === 'STAFF'
                ? 'border-indigo-600 text-indigo-700 dark:text-indigo-300'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Staff Management</span>
          </button>
        </div>

        {/* Tab 1: Profile & Store Settings */}
        {activeTab === 'PROFILE' && (
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Your Full Name
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Login Mobile Number
                </label>
                <input
                  type="tel"
                  value={loginPhone}
                  disabled
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/60 text-sm text-slate-500 tabular-nums"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Store Details, Express Fee &amp; Optional GST
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Store Display Name
                  </label>
                  <input
                    type="text"
                    value={storeName}
                    onChange={(e) => setStoreName(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Store UPI ID (for Customer QR)
                  </label>
                  <input
                    type="text"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="store@upi"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Express Service Fee (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={expressFee}
                    onChange={(e) => setExpressFee(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800 text-sm font-semibold tabular-nums"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">
                    Flat priority charge per order (e.g. ₹30–₹50)
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Store Address (Optional)
                  </label>
                  <input
                    type="text"
                    value={storeAddress}
                    onChange={(e) => setStoreAddress(e.target.value)}
                    placeholder="Area, landmark, or city"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800 text-sm"
                  />
                </div>
              </div>

              <label className="flex items-center justify-between rounded-2xl border border-slate-200/80 dark:border-slate-800 p-3.5 cursor-pointer">
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    Enable GST Billing (Optional)
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Include GST breakdown on customer bills and digital receipts
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={gstEnabled}
                  onChange={(e) => setGstEnabled(e.target.checked)}
                  className="w-4 h-4 accent-indigo-600 rounded"
                />
              </label>

              {upiId && (
                <div className="pt-1">
                  <UpiQrCode
                    upiId={upiId}
                    payeeName={storeName || 'VastraDesk Store'}
                    orderNumber="STORE-PREVIEW"
                    compact
                    showCopyButton={false}
                    label="Store UPI QR Preview"
                  />
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={savingProfile}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {savingProfile ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Save Changes
                  </>
                )}
              </button>
            </div>
          </form>
        )}

        {/* Tab 2: Change Password */}
        {activeTab === 'PASSWORD' && (
          <form onSubmit={handleChangePassword} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Current Password
              </label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                New Password
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="submit"
                disabled={savingPassword}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                {savingPassword && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Update Password
              </button>
            </div>
          </form>
        )}

        {/* Tab 3: Staff Management */}
        {activeTab === 'STAFF' && (
          <div className="space-y-4">
            <form
              onSubmit={handleCreateStaff}
              className="rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 space-y-3"
            >
              <p className="text-xs font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                <UserPlus className="w-4 h-4 text-indigo-600" />
                Add Counter Staff Member
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  placeholder="Staff Full Name"
                  value={staffName}
                  onChange={(e) => setStaffName(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800 text-xs"
                />
                <input
                  type="tel"
                  maxLength={10}
                  placeholder="10-digit Mobile"
                  value={staffPhone}
                  onChange={(e) => setStaffPhone(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800 text-xs tabular-nums"
                />
                <input
                  type="text"
                  value={staffPassword}
                  onChange={(e) => setStaffPassword(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800 text-xs"
                />
              </div>

              <button
                type="submit"
                disabled={creatingStaff}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                {creatingStaff && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Create Staff Login
              </button>
            </form>

            {loadingStaff ? (
              <div className="py-8 text-center text-xs text-slate-400">
                Loading staff members...
              </div>
            ) : (
              <div className="space-y-2.5 max-h-60 overflow-y-auto">
                {staffList.map((member) => {
                  const isActive = member.isActive !== false;
                  return (
                    <div
                      key={member.id}
                      className="rounded-2xl border border-slate-200/80 dark:border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-slate-900 dark:text-white">
                            {member.name}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              isActive
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {isActive ? 'Active' : 'Inactive'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                          Login Mobile:{' '}
                          <strong className="text-slate-700 dark:text-slate-300">
                            {member.phone}
                          </strong>
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleResetStaffPassword(member)}
                          className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                        >
                          <KeyRound className="w-3.5 h-3.5 text-slate-500" />
                          <span>Reset Password</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleResetStaffPassword(member)}
                          title="Reset password credentials"
                          aria-label={`Reset password for ${member.name}`}
                          className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-indigo-600"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleToggleStaffActive(member)}
                          title={isActive ? 'Deactivate staff account' : 'Activate staff account'}
                          aria-label={
                            isActive ? `Deactivate ${member.name}` : `Activate ${member.name}`
                          }
                          className="p-2 rounded-xl border border-amber-200 dark:border-amber-900/60 text-amber-600 hover:bg-amber-50"
                        >
                          <Power className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDeleteStaff(member)}
                          title="Remove staff member"
                          aria-label={`Remove ${member.name}`}
                          className="p-2 rounded-xl border border-rose-200 dark:border-rose-900/60 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};