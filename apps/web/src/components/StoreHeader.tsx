import React, { useEffect, useRef, useState } from 'react';
import { VastraDeskWordmark } from './VastraDeskWordmark';
import { getPlanTierVisual } from '../lib/planTierTheme';
import {
  ReceiptText,
  ClipboardList,
  Tag,
  BarChart3,
  Shirt,
  ChevronDown,
  User,
  QrCode,
  KeyRound,
  Users,
  CreditCard,
  LogOut,
} from 'lucide-react';
import { LanguageSwitch, useLanguage } from '../lib/useLanguage';
import { tr } from '../lib/i18n';

export type PortalRoute = 'pos' | 'orders' | 'pricing' | 'reports';

export type ProfileMenuAction = 'profile' | 'upi' | 'password' | 'staff' | 'billing' | 'logout';

interface StoreHeaderProps {
  activeRoute: PortalRoute;
  onNavigate: (route: PortalRoute) => void;
  onProfileAction?: (action: ProfileMenuAction) => void;
  storeName?: string;
  storeId?: string;
  staffName?: string;
  storeCode?: string;
  planTier?: string;
  isOnline?: boolean;
  userName?: string;
  userAvatarUrl?: string;
  isStoreOwner?: boolean;
}

const NAV_TABS: Array<{
  id: PortalRoute;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  ownerOnly?: boolean;
}> = [
  { id: 'pos', label: 'Counter Billing', icon: ReceiptText },
  { id: 'orders', label: 'Orders & Racks', icon: ClipboardList },
  { id: 'pricing', label: 'Services & Pricing', icon: Tag, ownerOnly: true },
  { id: 'reports', label: 'Reports & Insights', icon: BarChart3, ownerOnly: true },
];

export const StoreHeader: React.FC<StoreHeaderProps> = ({
  activeRoute,
  onNavigate,
  onProfileAction,
  storeName,
  storeId,
  storeCode,
  planTier,
  isOnline = true,
  userName = 'Account',
  userAvatarUrl,
  isStoreOwner = true,
}) => {
  const { lang, setLang } = useLanguage();
  const [menuOpen, setMenuOpen] = useState(false);
  const [faviconFailed, setFaviconFailed] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [menuOpen]);

  const triggerAction = (action: ProfileMenuAction) => {
    setMenuOpen(false);
    onProfileAction?.(action);
  };

  const initials = (userName || 'U')
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const resolvedStoreName = (storeName || storeCode || 'Store').trim();
  const resolvedStoreId = (storeId || storeCode || '').trim();
  const tierVisual = getPlanTierVisual(planTier);
  const visibleTabs = NAV_TABS.filter((tab) => !tab.ownerOnly || isStoreOwner);

  return (
    <header className="sticky top-0 z-40 w-full bg-white border-b border-slate-200/80 text-slate-900">
      {/* Row 1: Brand + Desktop Nav + Global Language Switch + Profile */}
      <div className="w-full px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1 md:flex-initial">
          {faviconFailed ? (
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#4F46E5] text-white flex items-center justify-center shadow-xs shrink-0">
              <Shirt className="w-4 h-4" />
            </div>
          ) : (
            <img
              src="/favicon.svg"
              alt={resolvedStoreName}
              onError={() => setFaviconFailed(true)}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl object-contain shrink-0"
            />
          )}

          <div className="flex flex-col justify-center space-y-0.5 min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              {tierVisual.emoji && (
                <span
                  title={tierVisual.title}
                  aria-label={tierVisual.title}
                  className="text-sm sm:text-[15px] leading-none shrink-0 select-none"
                >
                  {tierVisual.emoji}
                </span>
              )}
              <span className="text-sm sm:text-[15px] font-extrabold text-slate-900 tracking-tight leading-none truncate">
                {resolvedStoreName}
              </span>
              {resolvedStoreId && (
                <span
                  title={isOnline ? 'Store Online' : 'Store Offline'}
                  className="inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200/80 text-slate-700 text-[10px] font-bold tracking-wide leading-none shrink-0 tabular-nums"
                >
                  <span
                    aria-label={isOnline ? 'Store Online' : 'Store Offline'}
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      isOnline ? 'bg-emerald-500' : 'bg-slate-400'
                    }`}
                  />
                  <span>{resolvedStoreId}</span>
                </span>
              )}
            </div>
            <span className="text-[10px] sm:text-[11px] text-slate-500 font-medium leading-none truncate">
              {lang === 'te' ? (
                <>
                  <VastraDeskWordmark /> ఆధారితం
                </>
              ) : (
                <>
                  powered by <VastraDeskWordmark />
                </>
              )}
            </span>
          </div>
        </div>

        {/* Right: Desktop Nav + Global Language Switch + Profile Dropdown */}
        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          <nav
            aria-label="Primary Store Navigation"
            className="hidden md:flex items-center gap-1.5 flex-nowrap py-1"
          >
            {visibleTabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeRoute === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onNavigate(tab.id)}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition ${
                    active
                      ? 'bg-[#EEF2FF] text-[#4338CA] border border-[#C7D2FE]'
                      : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 border border-transparent'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{tr(tab.label, lang)}</span>
                </button>
              );
            })}
          </nav>

          <div className="shrink-0">
            <LanguageSwitch lang={lang} onChange={setLang} compact />
          </div>

          <div ref={menuRef} className="relative pl-1.5 sm:pl-2 border-l border-slate-200/80 shrink-0">
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              className="inline-flex items-center gap-1.5 sm:gap-2 px-1.5 sm:px-2 py-1.5 rounded-xl bg-white hover:bg-slate-100/80 text-slate-900 transition text-left"
            >
              {userAvatarUrl ? (
                <img
                  src={userAvatarUrl}
                  alt={userName}
                  className="w-7 h-7 rounded-full object-cover border border-slate-200"
                />
              ) : (
                <div className="w-7 h-7 rounded-full bg-slate-800 text-white text-[11px] font-bold flex items-center justify-center">
                  {initials}
                </div>
              )}
              <span className="hidden lg:inline text-xs font-bold text-slate-800 whitespace-nowrap">
                {userName}
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                  menuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-60 rounded-2xl bg-white text-slate-900 border border-slate-200 shadow-xl py-1.5 z-50"
              >
                <div className="px-3.5 py-2 border-b border-slate-100">
                  <p className="text-xs font-extrabold text-slate-900 truncate">{userName}</p>
                  <p className="text-[11px] text-slate-500 truncate">
                    {isStoreOwner ? tr('Store Owner', lang) : tr('Counter Staff', lang)}
                    {resolvedStoreId ? ` · ${resolvedStoreId}` : ''}
                  </p>
                </div>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => triggerAction('profile')}
                  className="w-full px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2.5"
                >
                  <User className="w-3.5 h-3.5 text-[#4F46E5]" />
                  <span>
                    {isStoreOwner
                      ? tr('Manage Profile & Store', lang)
                      : tr('Manage Profile', lang)}
                  </span>
                </button>

                {isStoreOwner && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => triggerAction('upi')}
                    className="w-full px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2.5"
                  >
                    <QrCode className="w-3.5 h-3.5 text-[#4F46E5]" />
                    <span>{tr('UPI ID & QR Settings', lang)}</span>
                  </button>
                )}

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => triggerAction('password')}
                  className="w-full px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2.5"
                >
                  <KeyRound className="w-3.5 h-3.5 text-[#4F46E5]" />
                  <span>{tr('Change Password', lang)}</span>
                </button>

                {isStoreOwner && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => triggerAction('staff')}
                    className="w-full px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2.5"
                  >
                    <Users className="w-3.5 h-3.5 text-[#4F46E5]" />
                    <span>{tr('Staff Management', lang)}</span>
                  </button>
                )}

                {isStoreOwner && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => triggerAction('billing')}
                    className="w-full px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2.5"
                  >
                    <CreditCard className="w-3.5 h-3.5 text-[#4F46E5]" />
                    <span>Subscription &amp; Plan</span>
                  </button>
                )}

                <div className="my-1 border-t border-slate-100" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => triggerAction('logout')}
                  className="w-full px-3.5 py-2 text-left text-xs font-semibold text-rose-600 hover:bg-rose-50 flex items-center gap-2.5"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{tr('Sign Out', lang)}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Row 2 (Mobile & Tablet < md): Clean Horizontally Scrollable Navigation Tabs */}
      <nav
        aria-label="Mobile Store Navigation"
        className="flex md:hidden items-center gap-1.5 px-3 py-2 border-t border-slate-100 bg-slate-50/70 overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
      >
        {visibleTabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeRoute === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onNavigate(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition ${
                active
                  ? 'bg-[#EEF2FF] text-[#4338CA] border border-[#C7D2FE]'
                  : 'bg-white text-slate-600 border border-slate-200/80 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tr(tab.label, lang)}</span>
            </button>
          );
        })}
      </nav>
    </header>
  );
};
