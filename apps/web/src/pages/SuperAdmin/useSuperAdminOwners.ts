import { useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../../lib/apiClient';
import { getStorePlanSummary } from '../../lib/planTierTheme';
import { toast } from '../../components/Toast';
import {
  type AdminBillingCycle,
  type AdminPlanTier,
  type AdminViewTab,
  type DirectoryFilter,
  type EnrichedOwnerRow,
  PLAN_PRESETS,
  type SharedCredentials,
  type SortField,
  formatPlanPriceBadge,
  getDaysLeft,
} from './types';

export function useSuperAdminOwners() {
  const [owners, setOwners] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [adminTab, setAdminTab] = useState<AdminViewTab>('stores');
  const [directoryFilter, setDirectoryFilter] = useState<DirectoryFilter>('ALL');
  const [sortBy, setSortBy] = useState<SortField>('RECENT');
  const [searchQuery, setSearchQuery] = useState('');

  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [savingQuota, setSavingQuota] = useState(false);
  const [savingSubscription, setSavingSubscription] = useState(false);
  const [resettingPassword, setResettingPassword] = useState(false);
  const [deletingOwner, setDeletingOwner] = useState(false);
  const [savingOwnerEdit, setSavingOwnerEdit] = useState(false);

  const [sharedCred, setSharedCred] = useState<SharedCredentials | null>(null);

  const loadOwners = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch('/api/v1/admin/owners', { bypassCache: true });
      setOwners(Array.isArray(data) ? data : []);
    } catch (err: any) {
      const msg = err?.message || 'Could not load registered store owners.';
      setError(msg);
      toast.error('Load Failed', msg);
    } finally {
      setLoading(false);
    }
  };

  const handleTabChange = (nextTab: AdminViewTab) => {
    setAdminTab(nextTab);
    setDirectoryFilter('ALL');
    if (nextTab === 'renewals') {
      setSortBy('RENEWAL');
    } else if (nextTab === 'stores') {
      setSortBy('RECENT');
    }
  };

  useEffect(() => {
    void loadOwners();
  }, []);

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

  const enrichedOwners = useMemo<EnrichedOwnerRow[]>(() => {
    return owners.map((o) => {
      const plan = getStorePlanSummary(o);
      const monthlyQuota = Math.max(0, Number(o.waQuotaMonthly ?? plan.waQuota ?? 0));
      const addonRemaining = Math.max(
        0,
        Number(o.waAddonRemaining ?? o.tenant?.waAddonRemaining ?? 0),
      );
      const waUsed = Math.max(0, Number(o.waUsedCurrent ?? o.whatsappSentCount ?? 0));
      const totalQuota =
        o.totalQuota !== undefined
          ? Math.max(0, Number(o.totalQuota))
          : monthlyQuota + addonRemaining;
      const waRemaining =
        o.remainingQuota !== undefined
          ? Math.max(0, Number(o.remainingQuota))
          : Math.max(0, monthlyQuota - waUsed) + addonRemaining;
      const waUsagePct =
        totalQuota > 0
          ? Math.min(100, Math.round(((totalQuota - waRemaining) / totalQuota) * 100))
          : 0;
      const daysLeft = getDaysLeft(plan.endsAt);
      const isExpiring7d =
        plan.accessState !== 'EXPIRED' &&
        daysLeft !== null &&
        daysLeft >= 0 &&
        daysLeft <= 7;

      return {
        raw: o,
        plan,
        monthlyQuota,
        addonRemaining,
        waUsed,
        totalQuota,
        waRemaining,
        waUsagePct,
        daysLeft,
        isExpiring7d,
      };
    });
  }, [owners]);

  const stats = useMemo(() => {
    let trialCount = 0;
    let paidCount = 0;
    let expiredCount = 0;
    let activeLoginsCount = 0;
    let expiring7dCount = 0;
    let totalWaUsed = 0;
    let totalWaQuota = 0;

    for (const row of enrichedOwners) {
      totalWaUsed += row.waUsed;
      totalWaQuota += row.totalQuota;
      if (row.raw.isActive) activeLoginsCount += 1;
      if (row.plan.accessState === 'EXPIRED') expiredCount += 1;
      else if (row.plan.isTrial) trialCount += 1;
      else if (row.plan.accessState === 'ACTIVE') paidCount += 1;
      if (row.isExpiring7d) expiring7dCount += 1;
    }

    const totalStores = enrichedOwners.length;
    const suspendedCount = Math.max(0, totalStores - activeLoginsCount);
    const trialPct = totalStores > 0 ? Math.round((trialCount / totalStores) * 100) : 0;
    const waBurnPct =
      totalWaQuota > 0 ? Math.min(100, Math.round((totalWaUsed / totalWaQuota) * 100)) : 0;

    return {
      totalStores,
      trialCount,
      paidCount,
      expiredCount,
      suspendedCount,
      expiring7dCount,
      trialPct,
      totalWaUsed,
      totalWaQuota,
      waBurnPct,
    };
  }, [enrichedOwners]);

  const filterCounts = useMemo(() => {
    let trial = 0;
    let paid = 0;
    let expiring7d = 0;
    let expired = 0;
    let suspended = 0;

    for (const row of enrichedOwners) {
      if (!row.raw.isActive) suspended += 1;
      if (row.plan.accessState === 'EXPIRED') expired += 1;
      else if (row.plan.isTrial) trial += 1;
      else if (row.plan.accessState === 'ACTIVE') paid += 1;
      if (row.isExpiring7d) expiring7d += 1;
    }

    return {
      ALL: enrichedOwners.length,
      TRIAL: trial,
      PAID: paid,
      EXPIRING_7D: expiring7d,
      EXPIRED: expired,
      SUSPENDED: suspended,
    };
  }, [enrichedOwners]);

  const filteredOwners = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const list = enrichedOwners.filter(({ raw: o, plan, isExpiring7d }) => {
      if (directoryFilter === 'TRIAL' && (!plan.isTrial || plan.accessState === 'EXPIRED')) {
        return false;
      }
      if (directoryFilter === 'PAID' && (plan.isTrial || plan.accessState === 'EXPIRED')) {
        return false;
      }
      if (directoryFilter === 'EXPIRING_7D' && !isExpiring7d) return false;
      if (directoryFilter === 'EXPIRED' && plan.accessState !== 'EXPIRED') return false;
      if (directoryFilter === 'SUSPENDED' && o.isActive) return false;

      if (!q) return true;
      const pinText = Array.isArray(o.servicePincodes) ? o.servicePincodes.join(' ') : '';
      return (
        String(o.storeName || '').toLowerCase().includes(q) ||
        String(o.storeCode || '').toLowerCase().includes(q) ||
        String(o.address || '').toLowerCase().includes(q) ||
        pinText.toLowerCase().includes(q) ||
        String(o.name || '').toLowerCase().includes(q) ||
        String(o.phone || '').toLowerCase().includes(q) ||
        String(o.username || '').toLowerCase().includes(q)
      );
    });

    const sorted = [...list];
    if (sortBy === 'RENEWAL') {
      sorted.sort((a, b) => (a.daysLeft ?? 9999) - (b.daysLeft ?? 9999));
    } else if (sortBy === 'ORDERS') {
      sorted.sort((a, b) => Number(b.raw.ordersCount || 0) - Number(a.raw.ordersCount || 0));
    } else if (sortBy === 'WA_USAGE') {
      sorted.sort((a, b) => b.waUsagePct - a.waUsagePct);
    }
    return sorted;
  }, [enrichedOwners, directoryFilter, searchQuery, sortBy]);

  const createTenant = async (payload: {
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
  }) => {
    setCreating(true);
    setError(null);
    try {
      const preset = PLAN_PRESETS[payload.planTier];
      const now = new Date();
      const durationDays =
        payload.planTier === 'TRIAL' ? 30 : payload.billingCycle === 'ANNUAL' ? 365 : 30;
      const periodEndIso = new Date(
        now.getTime() + durationDays * 24 * 60 * 60 * 1000,
      ).toISOString();

      const cleanedUsername = payload.ownerUsername.trim().toLowerCase() || undefined;
      const cleanedAadhaar = payload.ownerAadhaar.replace(/\D/g, '') || undefined;

      const res = await apiFetch('/api/v1/admin/tenants', {
        method: 'POST',
        body: JSON.stringify({
          storeName: payload.storeName,
          address: payload.address.trim() || undefined,
          pincode: payload.pincode.replace(/\D/g, '').slice(0, 6) || undefined,
          servicePincodes: payload.servicePincodes.trim() || undefined,
          pickupEnabled: payload.pickupEnabled,
          ownerName: payload.ownerName,
          ownerUsername: cleanedUsername,
          ownerPhone: payload.ownerPhone,
          ownerAadhaar: cleanedAadhaar,
          ownerPassword: payload.ownerPassword,
          mustChangePassword: true,
          upiId: payload.upiId,
          planTier: payload.planTier,
          billingCycle: payload.billingCycle,
          subscriptionStatus: payload.planTier === 'TRIAL' ? 'TRIALING' : 'ACTIVE',
          trialEndsAt: payload.planTier === 'TRIAL' ? periodEndIso : null,
          currentPeriodStart: payload.planTier === 'TRIAL' ? null : now.toISOString(),
          currentPeriodEnd: payload.planTier === 'TRIAL' ? null : periodEndIso,
          waQuotaMonthly: preset.waQuotaMonthly,
          maxStaffCount: preset.maxStaffCount,
          subscriptionNotes: payload.subscriptionNotes.trim() || undefined,
        }),
      });
      const assignedCode = res?.tenant?.storeCode || nextAutoStoreCode;
      const generatedCode = res?.activationCode || res?.whatsappCode;
      setSharedCred({
        title: `${payload.storeName} (${assignedCode}) · ${payload.ownerName} · ${preset.name} (${formatPlanPriceBadge(
          payload.planTier,
          payload.billingCycle,
        )})`,
        username: res?.owner?.username || cleanedUsername,
        phone: payload.ownerPhone,
        password: res?.temporaryPassword || payload.ownerPassword,
        activationCode: generatedCode,
        deliveryMode: res?.activationDeliveryStatus || 'MANUAL_SHARE',
      });
      toast.success(
        'Store Owner Registered',
        generatedCode
          ? res?.activationDeliveryStatus === 'SENT'
            ? `Activation code (${generatedCode}) sent on WhatsApp to +91 ${payload.ownerPhone}.`
            : `Credentials & 8-char code (${generatedCode}) ready to share with ${payload.ownerName}.`
          : `${payload.ownerName} onboarded. Credentials ready to share.`,
      );
      await loadOwners();
      return true;
    } catch (err: any) {
      const msg = err?.message || 'Could not register store owner.';
      setError(msg);
      toast.error('Registration Failed', msg);
      return false;
    } finally {
      setCreating(false);
    }
  };

  const resendActivationCode = async (owner: any) => {
    setBusyId(owner.id);
    try {
      const res = await apiFetch(`/api/v1/admin/users/${owner.id}/resend-activation`, {
        method: 'POST',
      });
      const nextCode = res?.activationCode || res?.whatsappCode;
      setSharedCred((prev) => ({
        title: `${owner.storeName} (${owner.storeCode}) · ${owner.name}`,
        username: owner.username,
        phone: owner.phone,
        password: prev && prev.phone === owner.phone ? prev.password : '••••••••',
        activationCode: nextCode,
        deliveryMode: res?.activationDeliveryStatus || 'MANUAL_SHARE',
      }));
      toast.success(
        'Activation Code Generated',
        nextCode
          ? res?.activationDeliveryStatus === 'SENT'
            ? `8-char code ${nextCode} sent on WhatsApp to +91 ${owner.phone}.`
            : `8-char code ${nextCode} ready to share with ${owner.name}.`
          : `New 8-character code ready for ${owner.phone}.`,
      );
      await loadOwners();
    } catch (err: any) {
      toast.error('Code Generation Failed', err?.message || 'Could not generate activation code.');
    } finally {
      setBusyId(null);
    }
  };

  const saveOwnerEdit = async (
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
  ) => {
    setSavingOwnerEdit(true);
    try {
      await apiFetch(`/api/v1/admin/users/${ownerId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: payload.name,
          phone: payload.phone,
          username: payload.username.trim().toLowerCase() || null,
        }),
      });
      if (
        payload.tenantId &&
        (payload.storeName !== undefined ||
          payload.upiId !== undefined ||
          payload.address !== undefined ||
          payload.servicePincodes !== undefined ||
          payload.pickupEnabled !== undefined)
      ) {
        await apiFetch(`/api/v1/admin/tenants/${payload.tenantId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            ...(payload.storeName?.trim() ? { name: payload.storeName.trim() } : {}),
            ...(payload.upiId !== undefined ? { upiId: payload.upiId.trim() } : {}),
            ...(payload.address !== undefined ? { address: payload.address.trim() } : {}),
            ...(payload.servicePincodes !== undefined
              ? { servicePincodes: payload.servicePincodes }
              : {}),
            ...(payload.pickupEnabled !== undefined
              ? { pickupEnabled: payload.pickupEnabled }
              : {}),
          }),
        });
      }
      toast.success('Store & Owner Updated', `${payload.name} (${payload.phone}) saved.`);
      await loadOwners();
      return true;
    } catch (err: any) {
      toast.error('Update Failed', err?.message || 'Could not update store owner.');
      return false;
    } finally {
      setSavingOwnerEdit(false);
    }
  };

  const updateSubscription = async (
    owner: any,
    payload: {
      planTier: AdminPlanTier;
      billingCycle: AdminBillingCycle;
      extendDays?: number;
      notes?: string;
    },
  ) => {
    if (!owner?.tenantId) return false;
    setSavingSubscription(true);
    setBusyId(owner.id);
    try {
      const preset = PLAN_PRESETS[payload.planTier];
      await apiFetch(`/api/v1/admin/tenants/${owner.tenantId}/subscription`, {
        method: 'PATCH',
        body: JSON.stringify({
          planTier: payload.planTier,
          billingCycle: payload.billingCycle,
          subscriptionStatus: payload.planTier === 'TRIAL' ? 'TRIALING' : 'ACTIVE',
          waQuotaMonthly: preset.waQuotaMonthly,
          maxStaffCount: preset.maxStaffCount,
          ...(payload.extendDays ? { extendDays: payload.extendDays } : {}),
          ...(payload.notes?.trim() ? { notes: payload.notes.trim() } : {}),
        }),
      });
      toast.success(
        'Subscription Updated',
        `${owner.storeName} moved to ${preset.name}${payload.extendDays ? ` (+${payload.extendDays}d)` : ''}.`,
      );
      await loadOwners();
      return true;
    } catch (err: any) {
      toast.error('Subscription Update Failed', err?.message || 'Could not update subscription.');
      return false;
    } finally {
      setSavingSubscription(false);
      setBusyId(null);
    }
  };

  const toggleOwnerActive = async (owner: any) => {
    setBusyId(owner.id);
    try {
      const nextActive = !owner.isActive;
      await apiFetch(`/api/v1/admin/users/${owner.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: nextActive }),
      });
      toast.success(
        nextActive ? 'Store Access Restored' : 'Store Suspended',
        `${owner.name} (${owner.storeName}) is now ${nextActive ? 'active' : 'suspended'}.`,
      );
      await loadOwners();
    } catch (err: any) {
      toast.error('Status Update Failed', err?.message || 'Could not update owner status.');
    } finally {
      setBusyId(null);
    }
  };

  const deleteOwner = async (owner: any) => {
    setDeletingOwner(true);
    setBusyId(owner.id);
    try {
      await apiFetch(`/api/v1/admin/users/${owner.id}`, { method: 'DELETE' });
      if (sharedCred?.phone === owner.phone) setSharedCred(null);
      toast.success('Store & Owner Deleted', `${owner.name} (${owner.storeName}) removed.`);
      await loadOwners();
      return true;
    } catch (err: any) {
      toast.error('Delete Failed', err?.message || 'Could not delete store owner.');
      return false;
    } finally {
      setDeletingOwner(false);
      setBusyId(null);
    }
  };

  const updateQuota = async (owner: any, rawQuota: string) => {
    const nextQuota = Math.floor(Number(rawQuota));
    if (Number.isNaN(nextQuota) || nextQuota < 0) {
      toast.error('Invalid Quota', 'Enter a valid non-negative monthly WhatsApp quota.');
      return false;
    }
    setSavingQuota(true);
    setBusyId(owner.tenantId);
    try {
      await apiFetch(`/api/v1/admin/tenants/${owner.tenantId}`, {
        method: 'PATCH',
        body: JSON.stringify({ waQuotaMonthly: nextQuota }),
      });
      toast.success(
        'WhatsApp Quota Updated',
        `${owner.storeName} quota set to ${nextQuota.toLocaleString('en-IN')}/mo.`,
      );
      await loadOwners();
      return true;
    } catch (err: any) {
      toast.error('Quota Update Failed', err?.message || 'Could not update quota.');
      return false;
    } finally {
      setSavingQuota(false);
      setBusyId(null);
    }
  };

  const resetOwnerPassword = async (owner: any, rawNewPassword: string) => {
    const newPwd = String(rawNewPassword || '').trim();
    if (newPwd.length < 6) {
      toast.error('Invalid Password', 'Password must be at least 6 characters.');
      return false;
    }
    setResettingPassword(true);
    setBusyId(owner.id);
    try {
      const res = await apiFetch(`/api/v1/admin/users/${owner.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ newPassword: newPwd }),
      });
      setSharedCred({
        title: `${owner.storeName} (${owner.storeCode}) · ${res.name}`,
        username: owner.username,
        phone: res.phone,
        password: res.newPassword,
        activationCode: res?.activationCode,
        deliveryMode: res?.activationDeliveryStatus,
      });
      toast.success('Owner Password Reset', `Password updated for ${res.name} (${res.phone}).`);
      return true;
    } catch (err: any) {
      toast.error('Password Reset Failed', err?.message || 'Could not reset password.');
      return false;
    } finally {
      setResettingPassword(false);
      setBusyId(null);
    }
  };

  return {
    owners,
    filteredOwners,
    loading,
    error,
    adminTab,
    setAdminTab,
    handleTabChange,
    directoryFilter,
    setDirectoryFilter,
    sortBy,
    setSortBy,
    searchQuery,
    setSearchQuery,
    nextAutoStoreCode,
    stats,
    filterCounts,
    creating,
    busyId,
    savingQuota,
    savingSubscription,
    resettingPassword,
    deletingOwner,
    savingOwnerEdit,
    sharedCred,
    setSharedCred,
    loadOwners,
    createTenant,
    resendActivationCode,
    saveOwnerEdit,
    updateSubscription,
    toggleOwnerActive,
    deleteOwner,
    updateQuota,
    resetOwnerPassword,
  };
}
