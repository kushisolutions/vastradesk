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
  Star,
  Truck,
} from 'lucide-react';
import { LanguageSwitch, useLanguage } from '../lib/useLanguage';
import { tr } from '../lib/i18n';

export type PortalRoute = 'pos' | 'orders' | 'dispatch' | 'pricing' | 'reports' | 'feedback';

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
  canAccessFeedback?: boolean;
  pendingPickupCount?: number;
}

const NAV_TABS: Array<{
  id: PortalRoute;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  ownerOnly?: boolean;
  proOnly?: boolean;
}> = [
  { id: 'pos', label: 'Counter Billing', icon: ReceiptText },
  { id: 'orders', label: 'Orders & Racks', icon: ClipboardList },
  { id: 'dispatch', label: 'Pickup & Drop', icon: Truck },
  { id: 'pricing', label: 'Services & Pricing', icon: Tag, ownerOnly: true },
  { id: 'reports', label: 'Reports & Insights', icon: BarChart3, ownerOnly: true },
  {
    id: 'feedback',
    label: '⭐ Customer Feedback',
    icon: Star,
    ownerOnly: true,
    proOnly: true,
  },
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
  canAccessFeedback = false,
  pendingPickupCount = 0,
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
  const visibleTabs = NAV_TABS.filter(
    (tab) => (!tab.ownerOnly || isStoreOwner) && (!tab.proOnly || canAccessFeedback),
  );

  return (
    <header className="sticky top-0 z-40 w-full bg-white border-b border-slate-200/80 text-slate-900">
      {/* Row 1: Brand + Desktop Nav + Global Language Switch + Profile */}
      <div className="w-full px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4 pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))]">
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
              className="w-8 h-8 sm:w-9 sm:h-9 object-contain shrink-0 select-none"
            />
          )}

          <div className="flex flex-col justify-center space-y-0.5 min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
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
              {tierVisual.emoji && (
                <span
                  title={tierVisual.title}
                  aria-label={tierVisual.title}
                  className="text-lg sm:text-xl leading-none shrink-0 select-none"
                >
                  {tierVisual.emoji}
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
            className="hidden lg:flex items-center gap-1.5 flex-nowrap py-1"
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
                  {tab.id === 'dispatch' && pendingPickupCount > 0 && (
                    <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-extrabold leading-none tabular-nums">
                      {pendingPickupCount > 99 ? '99+' : pendingPickupCount}
                    </span>
                  )}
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

      {/* Mobile & Tablet (< lg): Native-style Fixed Bottom Navigation Bar */}
      <nav
        aria-label="Mobile Store Navigation"
        className={`lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/90 shadow-[0_-6px_24px_rgba(15,23,42,0.07)] grid ${
          visibleTabs.length >= 6
            ? 'grid-cols-6'
            : visibleTabs.length === 5
              ? 'grid-cols-5'
              : visibleTabs.length === 4
                ? 'grid-cols-4'
                : visibleTabs.length === 3
                  ? 'grid-cols-3'
                  : 'grid-cols-2'
        } gap-1 px-2 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom,0px))] pl-[max(0.5rem,env(safe-area-inset-left,0px))] pr-[max(0.5rem,env(safe-area-inset-right,0px))]`}
      >
        {visibleTabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeRoute === tab.id;
          const shortLabel =
            tab.id === 'pos'
              ? lang === 'te'
                ? 'బిల్లింగ్'
                : 'Billing'
              : tab.id === 'orders'
                ? lang === 'te'
                  ? 'ఆర్డర్లు'
                  : 'Orders'
                : tab.id === 'dispatch'
                  ? lang === 'te'
                    ? 'పికప్'
                    : 'Pickup'
                  : tab.id === 'pricing'
                    ? lang === 'te'
                      ? 'ధరలు'
                      : 'Pricing'
                    : tab.id === 'feedback'
                      ? lang === 'te'
                        ? 'ఫీడ్‌బ్యాక్'
                        : 'Feedback'
                      : lang === 'te'
                        ? 'నివేదికలు'
                        : 'Reports';
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onNavigate(tab.id)}
              aria-current={active ? 'page' : undefined}
              className={`relative min-h-[46px] px-1 py-1 rounded-2xl flex flex-col items-center justify-center gap-0.5 transition ${
                active
                  ? 'bg-[#EEF2FF] text-[#4338CA]'
                  : 'text-slate-500 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#4F46E5]' : ''}`} />
              {tab.id === 'dispatch' && pendingPickupCount > 0 && (
                <span className="absolute top-1 right-2 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-white text-[9px] font-extrabold flex items-center justify-center leading-none tabular-nums">
                  {pendingPickupCount > 9 ? '9+' : pendingPickupCount}
                </span>
              )}
              <span className="text-[10px] font-bold leading-tight truncate max-w-full">
                {shortLabel}
              </span>
            </button>
          );
        })}
      </nav>
    </header>
  );
};
