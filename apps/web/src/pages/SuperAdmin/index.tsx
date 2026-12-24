import React, { useMemo, useState } from 'react';
import { SuperAdminAnalyticsTab } from '../../components/SuperAdminAnalyticsTab';
import { ProfileModal } from '../../components/ProfileModal';
import { getStorePlanSummary } from '../../lib/planTierTheme';
import type { SuperAdminPageProps } from './types';
import { useSuperAdminOwners } from './useSuperAdminOwners';
import { SuperAdminHeader } from './SuperAdminHeader';
import { KpiStrip } from './KpiStrip';
import { CredentialsBanner } from './CredentialsBanner';
import { StoresTable } from './StoresTable';
import { RegisterStoreDrawer } from './RegisterStoreDrawer';
import { StoreInspectorDrawer } from './StoreInspectorDrawer';
import { DeleteStoreModal, QuotaModal } from './SuperAdminModals';

export const SuperAdminPage: React.FC<SuperAdminPageProps> = ({
  user,
  dark,
  onToggleDark,
  onUserUpdated,
  onLogout,
}) => {
  const {
    owners,
    filteredOwners,
    loading,
    error,
    adminTab,
    setAdminTab,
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
    deletingOwner,
    savingOwnerEdit,
    sharedCred,
    setSharedCred,
    loadOwners,
    createTenant,
    resendActivationCode,
    saveOwnerEdit,
    toggleOwnerActive,
    deleteOwner,
    updateQuota,
    resetOwnerPassword,
  } = useSuperAdminOwners();

  const [profileOpen, setProfileOpen] = useState(false);
  const [registerDrawerOpen, setRegisterDrawerOpen] = useState(false);

  const [inspectedOwnerId, setInspectedOwnerId] = useState<string | null>(null);
  const [inspectorStartEdit, setInspectorStartEdit] = useState(false);

  const [quotaTargetOwner, setQuotaTargetOwner] = useState<any | null>(null);
  const [quotaInput, setQuotaInput] = useState('150');

  const [deleteTargetOwner, setDeleteTargetOwner] = useState<any | null>(null);

  const inspectedOwner = useMemo(
    () => owners.find((o) => o.id === inspectedOwnerId) || null,
    [owners, inspectedOwnerId],
  );

  const openQuota = (owner: any) => {
    const summary = getStorePlanSummary(owner);
    setQuotaTargetOwner(owner);
    setQuotaInput(String(owner.waQuotaMonthly ?? summary.waQuota));
  };

  const handleConfirmQuota = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quotaTargetOwner) return;
    const ok = await updateQuota(quotaTargetOwner, quotaInput);
    if (ok) setQuotaTargetOwner(null);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTargetOwner) return;
    const ok = await deleteOwner(deleteTargetOwner);
    if (ok) {
      if (inspectedOwnerId === deleteTargetOwner.id) setInspectedOwnerId(null);
      setDeleteTargetOwner(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <SuperAdminHeader
        adminTab={adminTab}
        onTabChange={setAdminTab}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onOpenRegister={() => setRegisterDrawerOpen(true)}
        dark={dark}
        onToggleDark={onToggleDark}
        onOpenProfile={() => setProfileOpen(true)}
        onLogout={onLogout}
      />

      <main className="max-w-[1380px] mx-auto px-4 sm:px-6 py-6 space-y-5">
        {error && (
          <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 text-rose-700 text-xs font-semibold">
            {error}
          </div>
        )}

        {sharedCred && (
          <CredentialsBanner
            sharedCred={sharedCred}
            onDismiss={() => setSharedCred(null)}
          />
        )}

        {adminTab === 'analytics' ? (
          <SuperAdminAnalyticsTab />
        ) : (
          <>
            <KpiStrip
              stats={stats}
              onShowAllStores={() => {
                setAdminTab('stores');
                setDirectoryFilter('ALL');
              }}
              onShowExpiring={() => {
                setAdminTab('renewals');
                setDirectoryFilter('EXPIRING_7D');
              }}
            />

            <StoresTable
              adminTab={adminTab}
              rows={filteredOwners}
              loading={loading}
              busyId={busyId}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              sortBy={sortBy}
              onSortChange={setSortBy}
              directoryFilter={directoryFilter}
              onFilterChange={setDirectoryFilter}
              filterCounts={filterCounts}
              onRefresh={() => void loadOwners()}
              onResetFilters={() => {
                setSearchQuery('');
                setDirectoryFilter('ALL');
                setAdminTab('stores');
              }}
              onManage={(owner) => {
                setInspectorStartEdit(false);
                setInspectedOwnerId(owner.id);
              }}
              onEditOwner={(owner) => {
                setInspectorStartEdit(true);
                setInspectedOwnerId(owner.id);
              }}
              onNewCode={(owner) => void resendActivationCode(owner)}
              onResetPassword={(owner) => void resetOwnerPassword(owner)}
              onOpenQuota={openQuota}
              onToggleActive={(owner) => void toggleOwnerActive(owner)}
              onOpenDelete={(owner) => setDeleteTargetOwner(owner)}
            />
          </>
        )}
      </main>

      <RegisterStoreDrawer
        open={registerDrawerOpen}
        creating={creating}
        nextAutoStoreCode={nextAutoStoreCode}
        onClose={() => setRegisterDrawerOpen(false)}
        onSubmit={createTenant}
      />

      <StoreInspectorDrawer
        owner={inspectedOwner}
        startInEditMode={inspectorStartEdit}
        savingOwnerEdit={savingOwnerEdit}
        onClose={() => {
          setInspectorStartEdit(false);
          setInspectedOwnerId(null);
        }}
        onSaveEdit={saveOwnerEdit}
        onOpenQuota={openQuota}
        onNewCode={(owner) => void resendActivationCode(owner)}
        onResetPassword={(owner) => void resetOwnerPassword(owner)}
        onToggleActive={(owner) => void toggleOwnerActive(owner)}
        onOpenDelete={(owner) => setDeleteTargetOwner(owner)}
      />

      <DeleteStoreModal
        owner={deleteTargetOwner}
        deleting={deletingOwner}
        onClose={() => setDeleteTargetOwner(null)}
        onConfirm={() => void handleConfirmDelete()}
      />

      <QuotaModal
        owner={quotaTargetOwner}
        quotaInput={quotaInput}
        saving={savingQuota}
        onQuotaChange={setQuotaInput}
        onClose={() => setQuotaTargetOwner(null)}
        onSubmit={(e) => void handleConfirmQuota(e)}
      />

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

export default SuperAdminPage;
