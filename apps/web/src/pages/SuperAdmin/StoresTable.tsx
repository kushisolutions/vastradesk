import React, { useEffect, useRef, useState } from 'react';
import {
  Search,
  ArrowUpDown,
  RefreshCw,
  SlidersHorizontal,
  Loader2,
  ShieldAlert,
  MoreHorizontal,
  Send,
  KeyRound,
  MessageCircle,
  Pencil,
  Power,
  Trash2,
  MapPin,
  ExternalLink,
} from 'lucide-react';
import {
  type AdminViewTab,
  type DirectoryFilter,
  type EnrichedOwnerRow,
  type SortField,
  formatShortDate,
} from './types';

interface StoresTableProps {
  adminTab: AdminViewTab;
  rows: EnrichedOwnerRow[];
  loading: boolean;
  busyId: string | null;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  sortBy: SortField;
  onSortChange: (sort: SortField) => void;
  directoryFilter: DirectoryFilter;
  onFilterChange: (filter: DirectoryFilter) => void;
  filterCounts: Record<DirectoryFilter, number>;
  onRefresh: () => void;
  onResetFilters: () => void;
  onManage: (owner: any) => void;
  onEditOwner: (owner: any) => void;
  onRenewPlan?: (owner: any) => void;
  onNewCode: (owner: any) => void;
  onResetPassword: (owner: any) => void;
  onOpenQuota: (owner: any) => void;
  onToggleActive: (owner: any) => void;
  onOpenDelete: (owner: any) => void;
  onOpenStorePortal?: (owner: any) => void;
}

export const StoresTable: React.FC<StoresTableProps> = ({
  adminTab,
  rows,
  loading,
  busyId,
  searchQuery,
  onSearchChange,
  sortBy,
  onSortChange,
  directoryFilter,
  onFilterChange,
  filterCounts,
  onRefresh,
  onResetFilters,
  onManage,
  onEditOwner,
  onRenewPlan,
  onNewCode,
  onResetPassword,
  onOpenQuota,
  onToggleActive,
  onOpenDelete,
  onOpenStorePortal,
}) => {
  const [openMenuOwnerId, setOpenMenuOwnerId] = useState<string | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (
        openMenuOwnerId &&
        menuContainerRef.current &&
        !menuContainerRef.current.contains(e.target as Node)
      ) {
        setOpenMenuOwnerId(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuOwnerId(null);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openMenuOwnerId]);

  return (
    <section className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-2xs overflow-hidden">
      <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              {adminTab === 'renewals' ? 'Renewals & Expiry Queue' : 'Stores Directory'}
            </h2>
            <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300 tabular-nums">
              {rows.length}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative xl:hidden w-48 sm:w-60">
              <Search className="w-3.5 h-3.5 text-slate-400 left-3 top-1/2 -translate-y-1/2 absolute pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search store or phone..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 text-xs"
              />
            </div>

            <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 text-xs">
              <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
              <select
                aria-label="Sort stores"
                value={sortBy}
                onChange={(e) => onSortChange(e.target.value as SortField)}
                className="bg-transparent font-semibold text-slate-700 dark:text-slate-200 focus:outline-none"
              >
                <option value="RECENT">Sort: Recently Added</option>
                <option value="RENEWAL">Sort: Renewal Date</option>
                <option value="ORDERS">Sort: Orders</option>
                <option value="WA_USAGE">Sort: WA Usage</option>
              </select>
            </div>

            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              aria-label="Refresh stores"
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400 mr-1" />
          {(
            (adminTab === 'renewals'
              ? [
                  { key: 'ALL', label: `All Renewals (${filterCounts.ALL})` },
                  { key: 'EXPIRING_7D', label: `Expiring ≤ 7d (${filterCounts.EXPIRING_7D})` },
                  { key: 'EXPIRED', label: `Expired (${filterCounts.EXPIRED})` },
                  { key: 'SUSPENDED', label: `Suspended (${filterCounts.SUSPENDED})` },
                  { key: 'TRIAL', label: `Free Trial (${filterCounts.TRIAL})` },
                  { key: 'PAID', label: `Paid (${filterCounts.PAID})` },
                ]
              : [
                  { key: 'ALL', label: `All (${filterCounts.ALL})` },
                  { key: 'TRIAL', label: `Free Trial (${filterCounts.TRIAL})` },
                  { key: 'PAID', label: `Paid (${filterCounts.PAID})` },
                  { key: 'EXPIRING_7D', label: `Expiring ≤ 7d (${filterCounts.EXPIRING_7D})` },
                  { key: 'EXPIRED', label: `Expired (${filterCounts.EXPIRED})` },
                  { key: 'SUSPENDED', label: `Suspended (${filterCounts.SUSPENDED})` },
                ]) as Array<{ key: DirectoryFilter; label: string }>
          ).map((chip) => {
            const active = directoryFilter === chip.key;
            return (
              <button
                key={chip.key}
                type="button"
                onClick={() => onFilterChange(chip.key)}
                className={`px-3 py-1 rounded-full text-xs font-semibold border transition tabular-nums ${
                  active
                    ? 'bg-slate-900 dark:bg-indigo-600 text-white border-slate-900 dark:border-indigo-600'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-[#4F46E5]" />
          Loading stores...
        </div>
      ) : rows.length === 0 ? (
        <div className="py-12 px-4 text-center space-y-3">
          <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
            No matching stores found
          </p>
          <p className="text-xs text-slate-500">
            Adjust your filters or register a new dry-cleaning store.
          </p>
          <button
            type="button"
            onClick={onResetFilters}
            className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold hover:bg-slate-50"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <>
          <div className="hidden md:block overflow-x-auto" ref={menuContainerRef}>
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 bg-[#F8FAFC]/80 dark:bg-slate-800/40 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-5">Store &amp; Code</th>
                  <th className="py-3 px-4">Owner &amp; Contact</th>
                  <th className="py-3 px-4">Address &amp; Pincode</th>
                  <th className="py-3 px-4">Plan &amp; Renewal</th>
                  <th className="py-3 px-4">WhatsApp Quota</th>
                  <th className="py-3 px-4">Orders</th>
                  <th className="py-3 px-4">Access</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                {rows.map((row, rowIdx) => {
                  const { raw: owner, plan } = row;
                  const isMenuOpen = openMenuOwnerId === owner.id;
                  const openUpward = rows.length > 2 && rowIdx >= rows.length - 2;
                  return (
                    <tr
                      key={owner.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition"
                    >
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-2">
                          <span className="font-extrabold text-slate-900 dark:text-white">
                            {owner.storeName}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                            {owner.storeCode}
                          </span>
                        </div>
                        {owner.mustChangePassword && (
                          <span className="inline-flex items-center gap-1 mt-1 text-[10px] font-semibold text-amber-700">
                            <ShieldAlert className="w-3 h-3" />
                            Pending activation
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-slate-800 dark:text-slate-200">
                          {owner.name}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {owner.phone}
                          {owner.username ? ` · @${owner.username}` : ''}
                        </p>
                      </td>

                      <td className="py-3.5 px-4 max-w-[230px]">
                        <p
                          title={owner.address || 'No store address set'}
                          className="text-slate-800 dark:text-slate-200 font-medium truncate flex items-center gap-1"
                        >
                          <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                          <span className="truncate">
                            {owner.address || <span className="text-slate-400">No address</span>}
                          </span>
                        </p>
                        <div className="flex flex-wrap items-center gap-1 mt-1">
                          {Array.isArray(owner.servicePincodes) &&
                          owner.servicePincodes.length > 0 ? (
                            <>
                              {owner.servicePincodes.slice(0, 3).map((pin: string) => (
                                <span
                                  key={pin}
                                  className="px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-[#4338CA] dark:text-indigo-300 text-[10px] font-bold"
                                >
                                  {pin}
                                </span>
                              ))}
                              {owner.servicePincodes.length > 3 && (
                                <span className="text-[10px] font-semibold text-slate-500">
                                  +{owner.servicePincodes.length - 3}
                                </span>
                              )}
                            </>
                          ) : (
                            <span className="text-[10px] text-slate-400">No pincode</span>
                          )}
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              owner.pickupEnabled
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                                : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                            }`}
                          >
                            {owner.pickupEnabled ? 'Pickup On' : 'Pickup Off'}
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold ${plan.visual.badgeClass}`}
                        >
                          {plan.visual.shortLabel}
                        </span>
                        <p className="text-[11px] text-slate-500 mt-1">
                          {plan.endsAt ? formatShortDate(plan.endsAt) : 'No expiry'}
                          {row.daysLeft !== null && row.daysLeft >= 0
                            ? ` (${row.daysLeft}d)`
                            : row.daysLeft !== null
                              ? ' (Expired)'
                              : ''}
                        </p>
                      </td>

                      <td className="py-3.5 px-4 w-48">
                        <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mb-1">
                          <div
                            style={{ width: `${row.waUsagePct}%` }}
                            className={`h-full rounded-full ${
                              row.waRemaining === 0
                                ? 'bg-rose-600'
                                : row.waUsagePct >= 90
                                  ? 'bg-amber-500'
                                  : 'bg-[#4F46E5]'
                            }`}
                          />
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300">
                          <strong>{row.waUsed.toLocaleString('en-IN')}</strong> /{' '}
                          {row.totalQuota.toLocaleString('en-IN')}{' '}
                          <span className="text-slate-400">
                            ({row.waRemaining.toLocaleString('en-IN')} left)
                          </span>
                        </p>
                      </td>

                      <td className="py-3.5 px-4 font-semibold text-slate-800 dark:text-slate-200">
                        {owner.ordersCount ?? 0} orders
                      </td>

                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1.5 text-[11px] font-bold ${
                            owner.isActive ? 'text-emerald-700' : 'text-rose-600'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              owner.isActive ? 'bg-emerald-500' : 'bg-rose-600'
                            }`}
                          />
                          {owner.isActive ? 'Active' : 'Suspended'}
                        </span>
                      </td>

                      <td className="py-3.5 px-5 text-right relative">
                        <div className="inline-flex items-center gap-1.5">
                          {adminTab === 'renewals' && onRenewPlan && (
                            <button
                              type="button"
                              onClick={() => onRenewPlan(owner)}
                              className="px-3 py-1.5 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-bold shadow-2xs transition"
                            >
                              Renew
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onManage(owner)}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 text-xs font-bold text-slate-700 dark:text-slate-200"
                          >
                            Manage
                          </button>
                          <button
                            type="button"
                            disabled={busyId === owner.id}
                            aria-label={`More actions for ${owner.storeName}`}
                            onClick={() =>
                              setOpenMenuOwnerId((prev) =>
                                prev === owner.id ? null : owner.id,
                              )
                            }
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 text-slate-600"
                          >
                            {busyId === owner.id ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <MoreHorizontal className="w-4 h-4" />
                            )}
                          </button>
                        </div>

                        {isMenuOpen && (
                          <div
                            role="menu"
                            className={`absolute right-5 ${
                              openUpward ? 'bottom-full mb-1' : 'top-full mt-1'
                            } z-30 w-52 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl py-1.5 text-left text-xs`}
                          >
                            {onOpenStorePortal && owner.tenantId && (
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenMenuOwnerId(null);
                                  onOpenStorePortal(owner);
                                }}
                                className="w-full px-3.5 py-2 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 flex items-center gap-2 font-bold text-[#4338CA] dark:text-indigo-300"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                <span>Open Store Portal</span>
                              </button>
                            )}
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenMenuOwnerId(null);
                                onNewCode(owner);
                              }}
                              className="w-full px-3.5 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200"
                            >
                              <Send className="w-3.5 h-3.5 text-emerald-600" />
                              <span>New Activation Code</span>
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenMenuOwnerId(null);
                                onResetPassword(owner);
                              }}
                              className="w-full px-3.5 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200"
                            >
                              <KeyRound className="w-3.5 h-3.5 text-[#4F46E5]" />
                              <span>Reset Password</span>
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenMenuOwnerId(null);
                                onOpenQuota(owner);
                              }}
                              className="w-full px-3.5 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200"
                            >
                              <MessageCircle className="w-3.5 h-3.5 text-slate-500" />
                              <span>Adjust WA Quota</span>
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenMenuOwnerId(null);
                                onEditOwner(owner);
                              }}
                              className="w-full px-3.5 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200"
                            >
                              <Pencil className="w-3.5 h-3.5 text-slate-500" />
                              <span>Edit Owner</span>
                            </button>
                            <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenMenuOwnerId(null);
                                onToggleActive(owner);
                              }}
                              className="w-full px-3.5 py-2 hover:bg-amber-50 dark:hover:bg-amber-950/40 flex items-center gap-2 font-semibold text-amber-700"
                            >
                              <Power className="w-3.5 h-3.5" />
                              <span>{owner.isActive ? 'Suspend Store' : 'Restore Access'}</span>
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenMenuOwnerId(null);
                                onOpenDelete(owner);
                              }}
                              className="w-full px-3.5 py-2 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-2 font-semibold text-rose-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete Permanently</span>
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
            {rows.map((row) => {
              const { raw: owner, plan } = row;
              return (
                <div key={owner.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                          {owner.storeName}
                        </p>
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-bold text-slate-600">
                          {owner.storeCode}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500">
                        {owner.name} · {owner.phone}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[11px] text-slate-600">
                        <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                        <span className="truncate max-w-[200px]">
                          {owner.address || 'No address'}
                        </span>
                        {Array.isArray(owner.servicePincodes) &&
                          owner.servicePincodes.slice(0, 2).map((pin: string) => (
                            <span
                              key={pin}
                              className="px-1.5 py-0.5 rounded bg-indigo-50 text-[#4338CA] text-[10px] font-bold"
                            >
                              {pin}
                            </span>
                          ))}
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-bold ${
                        owner.isActive ? 'text-emerald-700' : 'text-rose-600'
                      }`}
                    >
                      {owner.isActive ? 'Active' : 'Suspended'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${plan.visual.badgeClass}`}>
                      {plan.visual.shortLabel}
                    </span>
                    <span>
                      WA: <strong>{row.waUsed}</strong>/{row.totalQuota} · {owner.ordersCount ?? 0} orders
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onManage(owner)}
                    className="w-full py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 dark:text-slate-200"
                  >
                    Manage Store
                  </button>
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
};
