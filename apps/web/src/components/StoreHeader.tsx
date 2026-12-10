import React from 'react';
import { Receipt, ClipboardList, CircleDollarSign, BarChart3, Shirt } from 'lucide-react';

export type PortalRoute = 'pos' | 'orders' | 'pricing' | 'reports';

interface StoreHeaderProps {
  activeRoute: PortalRoute;
  onNavigate: (route: PortalRoute) => void;
  staffName?: string;
  storeCode?: string;
  isOnline?: boolean;
  userName?: string;
  userAvatarUrl?: string;
}

const NAV_TABS: Array<{
  id: PortalRoute;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'pos', label: 'Counter Billing', icon: Receipt },
  { id: 'orders', label: 'Orders & Racks', icon: ClipboardList },
  { id: 'pricing', label: 'Services & Pricing', icon: CircleDollarSign },
  { id: 'reports', label: 'Reports & Insights', icon: BarChart3 },
];

export const StoreHeader: React.FC<StoreHeaderProps> = ({
  activeRoute,
  onNavigate,
  staffName = 'Arun',
  storeCode = 'ST01',
  isOnline = true,
  userName = 'Raju G.',
  userAvatarUrl,
}) => {
  return (
    <header className="sticky top-0 z-40 w-full bg-white border-b border-slate-200/80">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-7 h-16 flex items-center justify-between gap-4">
        {/* Left: VastraDesk Brand + Status Pill */}
        <div className="flex items-center gap-3.5 shrink-0">
          <div className="w-9 h-9 rounded-xl bg-[#4F46E5] text-white flex items-center justify-center shadow-xs">
            <Shirt className="w-4.5 h-4.5" />
          </div>
          <div className="leading-tight">
            <span className="text-[15px] font-extrabold text-slate-900 tracking-tight block">
              VastraDesk
            </span>
            <span className="text-[11px] text-slate-400 font-medium block">
              by Kushvi Technologies
            </span>
          </div>
          <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200/70 text-emerald-700 text-[11px] font-semibold whitespace-nowrap ml-1">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isOnline ? 'bg-emerald-500' : 'bg-slate-400'
              }`}
            />
            {isOnline ? 'Online' : 'Offline'} · {staffName} · {storeCode}
          </span>
        </div>

        {/* Right: Horizontal Navigation + Profile Badge */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <nav
            aria-label="Primary Store Navigation"
            className="flex items-center gap-1.5 flex-nowrap overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] py-1"
          >
            {NAV_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeRoute === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onNavigate(tab.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition ${
                    active
                      ? 'bg-[#EEF2FF] text-[#4338CA] border border-[#C7D2FE]'
                      : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 border border-transparent'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="hidden md:flex items-center gap-2 pl-2 border-l border-slate-200/80 shrink-0">
            {userAvatarUrl ? (
              <img
                src={userAvatarUrl}
                alt={userName}
                className="w-7 h-7 rounded-full object-cover border border-slate-200"
              />
            ) : (
              <div className="w-7 h-7 rounded-full bg-slate-800 text-white text-[11px] font-bold flex items-center justify-center">
                {userName
                  .split(' ')
                  .map((p) => p[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase()}
              </div>
            )}
            <span className="text-xs font-bold text-slate-800 whitespace-nowrap">
              {userName}
            </span>
          </div>
        </div>
      </div>
    </header>
  );
};