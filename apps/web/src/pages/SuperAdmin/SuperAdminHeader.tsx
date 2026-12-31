import React from 'react';
import {
  Store,
  CalendarClock,
  BarChart3,
  Search,
  Plus,
  Sun,
  Moon,
  UserCog,
  LogOut,
} from 'lucide-react';
import { VastraDeskWordmark } from '../../components/VastraDeskWordmark';
import type { AdminViewTab } from './types';

interface SuperAdminHeaderProps {
  adminTab: AdminViewTab;
  onTabChange: (tab: AdminViewTab) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onOpenRegister: () => void;
  dark: boolean;
  onToggleDark: () => void;
  onOpenProfile: () => void;
  onLogout: () => void;
}

export const SuperAdminHeader: React.FC<SuperAdminHeaderProps> = ({
  adminTab,
  onTabChange,
  searchQuery,
  onSearchChange,
  onOpenRegister,
  dark,
  onToggleDark,
  onOpenProfile,
  onLogout,
}) => {
  const envLabel =
    String((import.meta as any).env?.VITE_ENV_LABEL || '').trim() ||
    (window.location.hostname === 'localhost' ? 'DEV' : 'PROD');

  return (
    <header className="sticky top-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200/80 dark:border-slate-800">
      <div className="max-w-[1380px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/favicon.svg"
            alt="VastraDesk"
            className="w-8 h-8 object-contain shrink-0 select-none"
          />
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-sm font-extrabold tracking-tight truncate">
              <VastraDeskWordmark />
            </span>
            <span className="hidden sm:inline-flex px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-bold">
              Super Admin
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              {envLabel}
            </span>
          </div>
        </div>

        <nav
          aria-label="Admin sections"
          className="hidden md:flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/70"
        >
          {(
            [
              { key: 'stores', label: 'Stores', icon: Store },
              { key: 'renewals', label: 'Renewals', icon: CalendarClock },
              { key: 'analytics', label: 'Visitor Analytics', icon: BarChart3 },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = adminTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => onTabChange(tab.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition ${
                  active
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <div className="relative hidden xl:block w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 left-3 top-1/2 -translate-y-1/2 absolute pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search stores, ST code, owner..."
              className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 text-xs"
            />
          </div>

          {adminTab !== 'analytics' && (
            <button
              type="button"
              onClick={onOpenRegister}
              className="px-3.5 py-2 rounded-xl bg-[#4F46E5] hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Register Store</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleDark}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50"
            title="Toggle theme"
          >
            {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onOpenProfile}
            className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-slate-50"
          >
            <UserCog className="w-3.5 h-3.5 text-[#4F46E5]" />
            <span className="hidden sm:inline">Admin</span>
          </button>

          <button
            type="button"
            onClick={onLogout}
            aria-label="Sign Out"
            className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 text-xs font-bold inline-flex items-center gap-1.5 transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </div>

      <div className="md:hidden px-4 pb-2.5 flex items-center gap-1.5 overflow-x-auto">
        {(
          [
            { key: 'stores', label: 'Stores' },
            { key: 'renewals', label: 'Renewals' },
            { key: 'analytics', label: 'Visitor Analytics' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => onTabChange(tab.key)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap ${
              adminTab === tab.key
                ? 'bg-[#4F46E5] text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>
    </header>
  );
};
