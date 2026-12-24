import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { VastraDeskWordmark } from '../../components/VastraDeskWordmark';
import { HEADER_NAV, type SectionId } from './types';

interface PublicHeaderProps {
  isLegalPage: boolean;
  activeSection: SectionId;
  onScrollTo: (e: React.MouseEvent, id: SectionId) => void;
  onGoRoute: (e: React.MouseEvent, target: string) => void;
}

export const PublicHeader: React.FC<PublicHeaderProps> = ({
  isLegalPage,
  activeSection,
  onScrollTo,
  onGoRoute,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleMobileNav = (e: React.MouseEvent, id: SectionId) => {
    setMobileOpen(false);
    onScrollTo(e, id);
  };

  const handleMobileRoute = (e: React.MouseEvent, target: string) => {
    setMobileOpen(false);
    onGoRoute(e, target);
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-neutral-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        <a
          href="#home"
          onClick={(e) => handleMobileNav(e, 'home')}
          className="flex items-center gap-2.5 min-w-0 shrink-0"
        >
          <img
            src="/favicon.svg"
            alt="VastraDesk"
            className="w-7 h-7 rounded-lg object-contain shrink-0"
          />
          <span className="text-base font-extrabold tracking-tight text-neutral-950 whitespace-nowrap">
            <VastraDeskWordmark />
          </span>
        </a>

        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-6 lg:gap-7 text-xs font-medium"
        >
          {HEADER_NAV.map((item) => {
            const active = !isLegalPage && activeSection === item.id;
            return (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={(e) => onScrollTo(e, item.id)}
                className={`whitespace-nowrap py-1 transition ${
                  active
                    ? 'text-[var(--vd-accent)] font-semibold border-b-2 border-[var(--vd-accent)]'
                    : 'text-neutral-600 hover:text-neutral-950'
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        <div className="hidden sm:flex items-center gap-2 shrink-0">
          <a
            href="/login"
            onClick={(e) => onGoRoute(e, '/login')}
            className="px-4 py-2 rounded-full border border-neutral-300 bg-white hover:bg-neutral-50 text-neutral-900 text-xs font-medium whitespace-nowrap transition"
          >
            Store Sign In
          </a>
          <a
            href="#contact"
            onClick={(e) => onScrollTo(e, 'contact')}
            className="px-4 py-2 rounded-full bg-[var(--vd-accent)] hover:bg-[var(--vd-accent-hover)] text-white text-xs font-semibold whitespace-nowrap transition"
          >
            Request Demo
          </a>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-controls="mobile-nav-drawer"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          className="sm:hidden inline-flex items-center justify-center w-10 h-10 rounded-full border border-neutral-300 text-neutral-900 hover:bg-neutral-50 transition"
        >
          {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
        </button>
      </div>

      {mobileOpen && (
        <div
          id="mobile-nav-drawer"
          className="sm:hidden border-t border-neutral-200 bg-white px-4 py-4 space-y-3"
        >
          <nav aria-label="Mobile navigation" className="flex flex-col space-y-1">
            {HEADER_NAV.map((item) => {
              const active = !isLegalPage && activeSection === item.id;
              return (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  onClick={(e) => handleMobileNav(e, item.id)}
                  className={`px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                    active
                      ? 'bg-[var(--vd-accent-soft)] text-[var(--vd-accent)] font-semibold'
                      : 'text-neutral-700 hover:bg-neutral-50'
                  }`}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>

          <div className="pt-2 border-t border-neutral-100 grid grid-cols-2 gap-2.5">
            <a
              href="/login"
              onClick={(e) => handleMobileRoute(e, '/login')}
              className="px-4 py-2.5 rounded-full border border-neutral-300 bg-white text-neutral-900 text-xs font-semibold text-center"
            >
              Store Sign In
            </a>
            <a
              href="#contact"
              onClick={(e) => handleMobileNav(e, 'contact')}
              className="px-4 py-2.5 rounded-full bg-[var(--vd-accent)] text-white text-xs font-semibold text-center"
            >
              Request Demo
            </a>
          </div>
        </div>
      )}
    </header>
  );
};
