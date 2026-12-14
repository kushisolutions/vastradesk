import React, { useState } from 'react';
import { VastraDeskWordmark } from './VastraDeskWordmark';
import { getPlanTierVisual } from '../lib/planTierTheme';
import { ClipboardList, Layers, BarChart3, Sparkles, Stamp } from 'lucide-react';

export type StorePortalTab = 'pos' | 'orders' | 'pricing' | 'reports';

interface StoreTopNavProps {
  activeTab: StorePortalTab;
  onSelectTab: (tab: StorePortalTab) => void;
  storeName?: string;
  staffName?: string;
  storeCode?: string;
  planTier?: string;
}

const NAV_ITEMS: Array<{
  id: StorePortalTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'pos', label: 'Counter Billing', icon: Stamp },
  { id: 'orders', label: 'Orders & Racks', icon: ClipboardList },
  { id: 'pricing', label: 'Services & Pricing', icon: Layers },
  { id: 'reports', label: 'Reports & Insights', icon: BarChart3 },
];

export const StoreTopNav: React.FC<StoreTopNavProps> = ({
  activeTab,
  onSelectTab,
  storeName = 'VastraDesk Store',
  staffName = 'Staff',
  storeCode = 'ST01',
  planTier,
}) => {
  const tierVisual = getPlanTierVisual(planTier);
  const [faviconFailed, setFaviconFailed] = useState(false);

  return (
    <header className="sticky top-0 z-40 w-full bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200/80 dark:border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* Brand */}
        <div className="flex items-center gap-2.5 shrink-0">
          {faviconFailed ? (
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-2xs">
              <Sparkles className="w-4 h-4" />
            </div>
          ) : (
            <img
              src="/favicon.svg"
              alt="Vastra Desk"
              onError={() => setFaviconFailed(true)}
              className="w-9 h-9 rounded-xl object-contain shrink-0"
            />
          )}
          <div className="leading-tight">
            <p className="text-sm tracking-tight">
              <VastraDeskWordmark />
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
              <span>{storeName} · {storeCode}</span>
              {tierVisual.emoji && <span className="text-base leading-none">{tierVisual.emoji}</span>}
            </p>
          </div>
        </div>

        {/* Always-Visible Horizontal Navigation */}
        <nav
          aria-label="Store Navigation"
          className="flex items-center gap-1.5 flex-nowrap overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] py-1"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition ${
                  isActive
                    ? 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 ring-1 ring-indigo-200/80 dark:ring-indigo-800'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Status & User Badge */}
        <div className="hidden md:flex items-center gap-2.5 shrink-0">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold whitespace-nowrap">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            Online
          </span>
          <span className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
            {staffName}
          </span>
        </div>
      </div>
    </header>
  );
};