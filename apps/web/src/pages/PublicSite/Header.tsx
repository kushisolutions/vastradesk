import React, { useEffect, useRef, useState } from 'react';
import { Menu, Truck, X } from 'lucide-react';
import { VastraDeskWordmark } from '../../components/VastraDeskWordmark';
import { SECTION_NAV, type SectionId } from './types';

interface PublicHeaderProps {
  activeSection: SectionId;
  isLegalPage: boolean;
  onScrollTo: (e: React.MouseEvent, id: SectionId) => void;
  onGoRoute: (e: React.MouseEvent, target: string) => void;
}

export const PublicHeader: React.FC<PublicHeaderProps> = ({
  activeSection,
  isLegalPage,
  onScrollTo,
  onGoRoute,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [pendingSection, setPendingSection] = useState<SectionId | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);

  const scrollWithOffset = (id: SectionId) => {
    const el = document.getElementById(id);
    if (!el) return;

    const headerHeight = headerRef.current?.getBoundingClientRect().height ?? 72;
    const targetTop = Math.max(
      0,
      el.getBoundingClientRect().top + window.scrollY - headerHeight - 12,
    );

    window.history.replaceState({}, '', id === 'home' ? '/' : `/#${id}`);
    window.scrollTo({ top: targetTop, behavior: 'smooth' });
  };

  useEffect(() => {
    if (!mobileOpen && pendingSection) {
      const id = pendingSection;
      setPendingSection(null);
      const raf = window.requestAnimationFrame(() => scrollWithOffset(id));
      return () => window.cancelAnimationFrame(raf);
    }
  }, [mobileOpen, pendingSection]);

  const handleDesktopNav = (e: React.MouseEvent, id: SectionId) => {
    if (isLegalPage) {
      onScrollTo(e, id);
      return;
    }
    e.preventDefault();
    scrollWithOffset(id);
  };

  const handleMobileNav = (e: React.MouseEvent, id: SectionId) => {
    if (isLegalPage) {
      setMobileOpen(false);
      onScrollTo(e, id);
      return;
    }
    e.preventDefault();
    setPendingSection(id);
    setMobileOpen(false);
  };

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-neutral-200"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <a
          href="#home"
          onClick={(e) => handleDesktopNav(e, 'home')}
          className="flex items-center gap-2.5 shrink-0"
        >
          <img
            src="/favicon.svg"
            alt="VastraDesk"
            className="w-8 h-8 rounded-lg object-contain border border-neutral-200 bg-white p-0.5"
          />
          <span className="text-base font-extrabold tracking-tight text-neutral-950">
            <VastraDeskWordmark />
          </span>
        </a>

        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-6 text-sm font-medium"
        >
          {SECTION_NAV.filter((item) => item.id !== 'home').map((item) => {
            const isActive = !isLegalPage && activeSection === item.id;
            return (
              <a
                key={item.id}
                href={`/#${item.id}`}
                onClick={(e) => handleDesktopNav(e, item.id)}
                className={`whitespace-nowrap transition ${
                  isActive
                    ? 'text-[var(--vd-accent)] font-semibold'
                    : 'text-neutral-600 hover:text-neutral-950'
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        <div className="hidden md:flex items-center gap-2 shrink-0">
          <a
            href="/pickup"
            onClick={(e) => onGoRoute(e, '/pickup')}
            className="px-4 py-2 rounded-full border border-[var(--vd-accent)]/30 bg-[var(--vd-accent-soft)] hover:bg-indigo-100 text-[var(--vd-accent)] text-xs font-bold whitespace-nowrap inline-flex items-center gap-1.5 transition"
          >
            <Truck className="w-3.5 h-3.5" />
            <span>Book Pickup</span>
          </a>
          <a
            href="/login"
            onClick={(e) => onGoRoute(e, '/login')}
            className="px-4 py-2 rounded-full bg-[var(--vd-accent)] hover:bg-[var(--vd-accent-hover)] text-white text-xs font-semibold whitespace-nowrap transition"
          >
            Store Sign In
          </a>
        </div>

        <button
          type="button"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((prev) => !prev)}
          className="md:hidden p-2 rounded-xl border border-neutral-200 text-neutral-800 hover:bg-neutral-50"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-neutral-200 bg-white px-4 py-3 space-y-1">
          {SECTION_NAV.map((item) => {
            const isActive = !isLegalPage && activeSection === item.id;
            return (
              <a
                key={item.id}
                href={`/#${item.id}`}
                onClick={(e) => handleMobileNav(e, item.id)}
                className={`block px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                  isActive
                    ? 'bg-[var(--vd-accent-soft)] text-[var(--vd-accent)] font-semibold'
                    : 'text-neutral-700 hover:bg-neutral-50'
                }`}
              >
                {item.label}
              </a>
            );
          })}
          <div className="pt-2 space-y-2">
            <a
              href="/pickup"
              onClick={(e) => {
                setMobileOpen(false);
                onGoRoute(e, '/pickup');
              }}
              className="flex w-full items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-[var(--vd-accent)]/30 bg-[var(--vd-accent-soft)] text-[var(--vd-accent)] text-sm font-bold"
            >
              <Truck className="w-4 h-4" />
              <span>Book Doorstep Pickup</span>
            </a>
            <a
              href="/login"
              onClick={(e) => {
                setMobileOpen(false);
                onGoRoute(e, '/login');
              }}
              className="block w-full text-center px-4 py-2.5 rounded-xl bg-[var(--vd-accent)] hover:bg-[var(--vd-accent-hover)] text-white text-sm font-semibold"
            >
              Store Sign In
            </a>
          </div>
        </div>
      )}
    </header>
  );
};