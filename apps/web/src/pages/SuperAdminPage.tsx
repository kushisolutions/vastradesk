import React, { useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck,
  Store,
  Plus,
  KeyRound,
  Loader2,
  LogOut,
  UserCog,
  Sun,
  Moon,
  Copy,
  Check,
  MessageCircle,
  ShoppingBag,
  RefreshCw,
  ExternalLink,
  Pencil,
  Power,
  Users,
  Hash,
} from 'lucide-react';
import { apiFetch } from '../lib/apiClient';
import { ProfileModal } from '../components/ProfileModal';
import { toast } from '../components/Toast';

interface SuperAdminPageProps {
  user: any;
  dark: boolean;
  onToggleDark: () => void;
  onUserUpdated: (nextUser: any) => void;
  onSwitchToStore: (tenantId: string) => Promise<void>;
  onLogout: () => void;
}

export const SuperAdminPage: React.FC<SuperAdminPageProps> = ({
  user,
  dark,
  onToggleDark,
  onUserUpdated,
  onSwitchToStore,
  onLogout,
}) => {
  const [profileOpen, setProfileOpen] = useState(false);

  const [owners, setOwners] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Register new Store & Store Owner form (Store Code auto-generated on server)
  const [storeName, setStoreName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('Owner@123');
  const [upiId, setUpiId] = useState('');
  const [creating, setCreating] = useState(false);

  // Inline Edit Store Owner
  const [editingOwnerId, setEditingOwnerId] = useState<string | null>(null);
  const [editOwnerName, setEditOwnerName] = useState('');
  const [editOwnerPhone, setEditOwnerPhone] = useState('');
  const [savingOwnerEdit, setSavingOwnerEdit] = useState(false);

  // Shared credentials banner
  const [sharedCred, setSharedCred] = useState<{
    title: string;
    phone: string;
    password: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [switchingTenantId, setSwitchingTenantId] = useState<string | null>(null);

  const nextAutoStoreCode = useMemo(() => {
    let maxNum = 0;
    const existing = new Set<string>();
    for (const o of owners) {
      const code = String(o.storeCode || '').trim().toUpperCase();
      if (code) existing.add(code);
      const match = code.match(/^ST(\d+)$/);
      if (match) {
        const num = parseInt(match[1], 10);
        if (!Number.isNaN(num) && num > maxNum) maxNum = num;
      }
    }
    let nextNum = Math.max(maxNum + 1, owners.length + 1);
    let candidate = `ST${String(nextNum).padStart(2, '0')}`;
    while (existing.has(candidate)) {
      nextNum += 1;
      candidate = `ST${String(nextNum).padStart(2, '0')}`;
    }
    return candidate;
  }, [owners]);

  const loadOwners = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch('/api/v1/admin/owners');
      setOwners(Array.isArray(data) ? data : []);
    } catch (err: any) {
      const msg = err?.message || 'Could not load registered store owners.';
      setError(msg);
      toast.error('Load Failed', msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOwners();
  }, []);

  const handleCreateTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError(null);
    try {
      const res = await apiFetch('/api/v1/admin/tenants', {
        method: 'POST',
        body: JSON.stringify({
          storeName,
          ownerName,
          ownerPhone,
          ownerPassword,
          upiId,
        }),
      });
      const assignedCode = res?.tenant?.storeCode || nextAutoStoreCode;
      setSharedCred({
        title: `${storeName} (${assignedCode}) · ${ownerName}`,
        phone: ownerPhone,
        password: res?.temporaryPassword || ownerPassword,
      });
      toast.success(
        'Store Owner Registered',
        `${ownerName} (${storeName} · ${assignedCode}) is active.`,
      );
      setStoreName('');
      setOwnerName('');
      setOwnerPhone('');
      setOwnerPassword('Owner@123');
      setUpiId('');
      await loadOwners();
    } catch (err: any) {
      const msg = err?.message || 'Could not register store owner.';
      setError(msg);
      toast.error('Registration Failed', msg);
    } finally {
      setCreating(false);
    }
  };

  const startEditOwner = (owner: any) => {
    setEditingOwnerId(owner.id);
    setEditOwnerName(owner.name);
    setEditOwnerPhone(owner.phone);
  };

  const handleSaveOwnerEdit = async (ownerId: string) => {
    setSavingOwnerEdit(true);
    try {
      await apiFetch(`/api/v1/admin/users/${ownerId}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: editOwnerName, phone: editOwnerPhone }),
      });
      setEditingOwnerId(null);
      toast.success('Store Owner Updated', `${editOwnerName} (${editOwnerPhone}) saved.`);
      await loadOwners();
    } catch (err: any) {
      toast.error('Update Failed', err?.message || 'Could not update store owner.');
    } finally {
      setSavingOwnerEdit(false);
    }
  };

  const handleToggleOwnerActive = async (owner: any) => {
    setBusyId(owner.id);
    try {
      const nextActive = !owner.isActive;
      await apiFetch(`/api/v1/admin/users/${owner.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: nextActive }),
      });
      toast.success(
        nextActive ? 'Store Owner Enabled' : 'Store Owner Disabled',
        `${owner.name} (${owner.storeName}) is now ${nextActive ? 'active' : 'disabled'}.`,
      );
      await loadOwners();
    } catch (err: any) {
      toast.error('Status Update Failed', err?.message || 'Could not update owner status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateQuota = async (owner: any) => {
    const next = window.prompt(
      `Monthly WhatsApp message quota for ${owner.storeName} (${owner.storeCode}):`,
      String(owner.waQuotaMonthly || 500),
    );
    if (!next || Number.isNaN(Number(next))) return;
    setBusyId(owner.tenantId);
    try {
      await apiFetch(`/api/v1/admin/tenants/${owner.tenantId}`, {
        method: 'PATCH',
        body: JSON.stringify({ waQuotaMonthly: Number(next) }),
      });
      toast.success(
        'WhatsApp Quota Updated',
        `${owner.storeName} quota set to ${Number(next)} messages/month.`,
      );
      await loadOwners();
    } catch (err: any) {
      toast.error('Quota Update Failed', err?.message || 'Could not update quota.');
    } finally {
      setBusyId(null);
    }
  };

  const handleResetOwnerPassword = async (owner: any) => {
    const newPwd = window.prompt(
      `Enter new password for ${owner.name} (${owner.phone} · ${owner.storeName}):`,
      'Owner@123',
    );
    if (!newPwd || newPwd.trim().length < 6) {
      if (newPwd !== null) {
        toast.error('Invalid Password', 'Password must be at least 6 characters.');
      }
      return;
    }
    setBusyId(owner.id);
    try {
      const res = await apiFetch(`/api/v1/admin/users/${owner.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ newPassword: newPwd.trim() }),
      });
      setSharedCred({
        title: `${owner.storeName} (${owner.storeCode}) · ${res.name}`,
        phone: res.phone,
        password: res.newPassword,
      });
      toast.success('Owner Password Reset', `Password updated for ${res.name} (${res.phone}).`);
    } catch (err: any) {
      toast.error('Password Reset Failed', err?.message || 'Could not reset password.');
    } finally {
      setBusyId(null);
    }
  };

  const handleOpenStore = async (tenantId: string) => {
    setSwitchingTenantId(tenantId);
    try {
      await onSwitchToStore(tenantId);
    } catch (err: any) {
      toast.error('Unable to Open Store', err?.message || 'Could not open store portal.');
    } finally {
      setSwitchingTenantId(null);
    }
  };

  const copyShared = async () => {
    if (!sharedCred) return;
    const text = `VastraDesk Store Owner Login (${sharedCred.title})\nMobile / Login ID: ${sharedCred.phone}\nPassword: ${sharedCred.password}\nPortal: https://vastradesk.co.in`;
    await navigator.clipboard.writeText(text).catch(() => {});
    setCopied(true);
    toast.success('Credentials Copied', 'Ready to paste and share with the store owner.');
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <header className="sticky top-0 z-40 bg-white/90 dark:bg-slate-900/90 backdrop-blur border-b border-slate-200/80 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                VastraDesk Super Admin Console
              </p>
              <p className="text-[11px] text-slate-500">
                {user?.name} ({user?.phone}) · Registered Store Owners Management
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleDark}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
              title="Toggle theme"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setProfileOpen(true)}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <UserCog className="w-4 h-4 text-indigo-600" />
              Admin Account &amp; Password
            </button>

            <button
              type="button"
              onClick={onLogout}
              className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {error && (
          <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 text-rose-700 text-xs font-semibold">
            {error}
          </div>
        )}

        {sharedCred && (
          <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                Store Owner Credentials Ready · {sharedCred.title}
              </p>
              <p className="text-xs text-emerald-700 dark:text-emerald-300 mt-0.5">
                Login Mobile: <strong>{sharedCred.phone}</strong> · Password:{' '}
                <strong>{sharedCred.password}</strong>
              </p>
            </div>
            <button
              type="button"
              onClick={copyShared}
              className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied!' : 'Copy & Share'}
            </button>
          </div>
        )}

        <form
          onSubmit={handleCreateTenant}
          className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Store className="w-4 h-4 text-indigo-600" />
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Register New Store &amp; Store Owner
              </h2>
            </div>

            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/70 border border-indigo-200/80 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-xs font-bold">
              <Hash className="w-3.5 h-3.5" />
              Auto Store Code: {nextAutoStoreCode}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <input
              type="text"
              required
              placeholder="Store Name (e.g. ShivaCleaners)"
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800 text-xs"
            />
            <input
              type="text"
              required
              placeholder="Store Owner Full Name"
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800 text-xs"
            />
            <input
              type="tel"
              required
              maxLength={10}
              placeholder="Owner 10-digit Mobile"
              value={ownerPhone}
              onChange={(e) => setOwnerPhone(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800 text-xs"
            />
            <input
              type="text"
              required
              minLength={6}
              placeholder="Initial Owner Password"
              value={ownerPassword}
              onChange={(e) => setOwnerPassword(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800 text-xs"
            />
            <input
              type="text"
              placeholder="Store UPI ID (optional)"
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800 text-xs"
            />
            <div className="px-3.5 py-2.5 rounded-xl border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/40 dark:bg-slate-800/40 flex items-center justify-between text-xs text-slate-500">
              <span>Store Code (Auto-generated)</span>
              <span className="font-extrabold text-indigo-600 dark:text-indigo-400">
                {nextAutoStoreCode}
              </span>
            </div>
          </div>

          <button
            type="submit"
            disabled={creating}
            className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
          >
            {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            {creating ? 'Registering Store Owner...' : 'Register Store & Owner'}
          </button>
        </form>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-indigo-600" />
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Registered Store Owners ({owners.length})
              </h2>
            </div>
            <button
              type="button"
              onClick={loadOwners}
              disabled={loading}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500"
              title="Refresh list"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-indigo-600' : ''}`} />
            </button>
          </div>

          {loading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
              Loading registered store owners...
            </div>
          ) : owners.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              No registered store owners found. Use the form above to register a store and owner.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {owners.map((owner) => {
                const isEditing = editingOwnerId === owner.id;
                return (
                  <div
                    key={owner.id}
                    className="p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 space-y-3"
                  >
                    {isEditing ? (
                      <div className="space-y-2.5">
                        <p className="text-xs font-bold text-indigo-600">
                          Edit Store Owner ({owner.storeName} · {owner.storeCode})
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={editOwnerName}
                            onChange={(e) => setEditOwnerName(e.target.value)}
                            className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                          />
                          <input
                            type="tel"
                            maxLength={10}
                            value={editOwnerPhone}
                            onChange={(e) => setEditOwnerPhone(e.target.value)}
                            className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                          />
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={savingOwnerEdit}
                            onClick={() => handleSaveOwnerEdit(owner.id)}
                            className="px-3.5 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold inline-flex items-center gap-1"
                          >
                            {savingOwnerEdit && <Loader2 className="w-3 h-3 animate-spin" />}
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingOwnerId(null)}
                            className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="px-2.5 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold">
                                {owner.storeCode}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  owner.isActive
                                    ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300'
                                }`}
                              >
                                {owner.isActive ? 'Active' : 'Disabled'}
                              </span>
                            </div>
                            <h3 className="text-base font-extrabold text-slate-900 dark:text-white mt-1.5">
                              {owner.name}
                            </h3>
                            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                              Store: <strong>{owner.storeName}</strong> · Mobile:{' '}
                              <strong>{owner.phone}</strong>
                            </p>
                          </div>

                          <div className="text-right text-xs text-slate-500 space-y-1">
                            <p className="inline-flex items-center gap-1">
                              <ShoppingBag className="w-3.5 h-3.5 text-indigo-600" />
                              {owner.ordersCount} orders
                            </p>
                            <p className="block">
                              <span className="inline-flex items-center gap-1">
                                <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                                {owner.whatsappSentCount} / {owner.waQuotaMonthly} WA
                              </span>
                            </p>
                          </div>
                        </div>

                        <div className="pt-3 border-t border-slate-200/70 dark:border-slate-700 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={switchingTenantId === owner.tenantId}
                            onClick={() => handleOpenStore(owner.tenantId)}
                            className="px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                          >
                            {switchingTenantId === owner.tenantId ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <ExternalLink className="w-3.5 h-3.5" />
                            )}
                            Open Store Portal
                          </button>

                          <button
                            type="button"
                            disabled={busyId === owner.id}
                            onClick={() => handleResetOwnerPassword(owner)}
                            className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            Reset Password
                          </button>

                          <button
                            type="button"
                            disabled={busyId === owner.tenantId}
                            onClick={() => handleUpdateQuota(owner)}
                            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                          >
                            WA Quota
                          </button>

                          <button
                            type="button"
                            onClick={() => startEditOwner(owner)}
                            className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300"
                            title="Edit Owner Details"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            disabled={busyId === owner.id}
                            onClick={() => handleToggleOwnerActive(owner)}
                            className={`p-1.5 rounded-xl border bg-white dark:bg-slate-900 ${
                              owner.isActive
                                ? 'border-rose-200 text-rose-600'
                                : 'border-emerald-200 text-emerald-600'
                            }`}
                            title={owner.isActive ? 'Disable Store Owner' : 'Enable Store Owner'}
                          >
                            <Power className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>

      <ProfileModal
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        user={user}
        tenant={null}
        onUpdated={(nextU) => onUserUpdated(nextU)}
      />
    </div>
  );
};