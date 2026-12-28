import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Truck } from 'lucide-react';
import { STORE_IMAGES, type SectionId } from './types';

interface CapabilityChapter {
  id: string;
  step: string;
  shortLabel: string;
  title: string;
  summary: string;
  detail: string;
  imageSrc: string;
  imageAlt: string;
  reverse?: boolean;
}

const CAPABILITY_CHAPTERS: CapabilityChapter[] = [
  {
    id: 'cap-intake',
    step: '01 / 06',
    shortLabel: 'Counter POS',
    title: 'Bill garments in seconds, right at the counter.',
    summary:
      'Replace carbon slips with a calm counter checkout. Select garments, record advance or UPI payments, and hand out instant digital receipts.',
    detail: 'Piece & KG billing · Optional GST slabs · On-screen UPI QR',
    imageSrc: STORE_IMAGES.intakePos,
    imageAlt: 'Garment counter intake and digital receipt handover illustration',
  },
  {
    id: 'cap-racks',
    step: '02 / 06',
    shortLabel: 'Rack Mapping',
    title: 'Every garment has a numbered home.',
    summary:
      'Map processed shirts, sarees, and suits directly to slots like A-04 and B-12 so peak-hour pickups never turn into a search.',
    detail: 'Rack A-04 to D-16 · Instant retrieval · Status lifecycle',
    imageSrc: STORE_IMAGES.rackSlots,
    imageAlt: 'Garment workshop racks organized into numbered slots A-04 and B-12',
    reverse: true,
  },
  {
    id: 'cap-whatsapp',
    step: '03 / 06',
    shortLabel: 'WhatsApp Alerts',
    title: 'Zero status calls. Clear pickup alerts.',
    summary:
      'Customers receive transactional WhatsApp updates at billing, rack readiness, and delivery with exact balance due and receipt links.',
    detail: 'Digital receipt link · Rack-ready alert · Opt-out compliant',
    imageSrc: STORE_IMAGES.whatsappAlert,
    imageAlt: 'Smartphone displaying WhatsApp pickup alert beside bagged garments',
  },
  {
    id: 'cap-catalog',
    step: '04 / 06',
    shortLabel: 'Rate Card',
    title: 'Your shop rates, structured cleanly.',
    summary:
      'Manage categories, garment types, and service overrides per counter without hardcoding rigid menus.',
    detail: 'Per-store overrides · Express slabs · Active toggles',
    imageSrc: STORE_IMAGES.catalogRates,
    imageAlt: 'Store owner reviewing custom garment rate card catalog on tablet',
    reverse: true,
  },
  {
    id: 'cap-photos',
    step: '05 / 06',
    shortLabel: 'Condition Proof',
    title: 'Document stains before care begins.',
    summary:
      'Capture intake photos of delicate borders, hems, or existing marks and attach them straight to the customer receipt.',
    detail: 'Inspection lamp proof · Item notes · Shared expectations',
    imageSrc: STORE_IMAGES.conditionPhotos,
    imageAlt: 'Clerk capturing condition proof photo of silk saree on inspection desk',
  },
  {
    id: 'cap-roles',
    step: '06 / 06',
    shortLabel: 'Owner & Staff',
    title: 'Separate counter speed from owner control.',
    summary:
      'Give counter staff focused billing and rack workflows while owners keep pricing, GST, staff logins, and reports.',
    detail: 'Multi-counter ready · Daily collections · Role boundaries',
    imageSrc: STORE_IMAGES.teamRoles,
    imageAlt: 'Multi-counter garment care store with staff POS and owner analytics',
    reverse: true,
  },
];

export const HeroSection: React.FC<{
  onScrollTo: (e: React.MouseEvent, id: SectionId) => void;
  onGoRoute: (e: React.MouseEvent, target: string) => void;
}> = ({ onScrollTo, onGoRoute }) => {
  return (
    <section id="home" className="scroll-mt-16 bg-white border-b border-neutral-200">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-12 sm:pt-20 pb-12 sm:pb-20 space-y-10 sm:space-y-14">
        <div className="max-w-3xl mx-auto text-center space-y-4 sm:space-y-5">
          <p className="text-[11px] sm:text-xs font-bold uppercase tracking-[0.18em] text-[var(--vd-accent)]">
            VastraDesk · Store OS for Garment Care
          </p>

          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold text-neutral-950 tracking-tight leading-[1.06]">
            Counter precision, crafted for garment care.
          </h1>

          <p className="text-sm sm:text-lg text-neutral-600 leading-relaxed max-w-2xl mx-auto">
            Fast counter billing, numbered rack slots, intake condition photos, UPI settlement,
            and WhatsApp pickup alerts built for laundries and dry cleaners.
          </p>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 pt-2">
            <a
              href="#contact"
              onClick={(e) => onScrollTo(e, 'contact')}
              className="px-6 py-3 rounded-full bg-[var(--vd-accent)] hover:bg-[var(--vd-accent-hover)] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition"
            >
              <span>Request Store Demo</span>
              <ArrowRight className="w-4 h-4" />
            </a>
            <a
              href="#pricing"
              onClick={(e) => onScrollTo(e, 'pricing')}
              className="px-6 py-3 rounded-full border border-neutral-300 bg-white hover:bg-neutral-50 text-neutral-900 text-sm font-medium inline-flex items-center justify-center transition"
            >
              Explore Pricing
            </a>
          </div>

          <p className="pt-1 text-xs sm:text-[13px] text-neutral-500 flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
            <span className="inline-flex items-center gap-1.5">
              <Truck className="w-3.5 h-3.5 text-[var(--vd-accent)]" />
              <span>Customer looking for laundry care?</span>
            </span>
            <a
              href="/pickup"
              onClick={(e) => onGoRoute(e, '/pickup')}
              className="font-semibold text-[var(--vd-accent)] hover:underline underline-offset-4 inline-flex items-center gap-0.5"
            >
              <span>Book doorstep pickup</span>
              <ArrowRight className="w-3 h-3" />
            </a>
            <span aria-hidden="true" className="text-neutral-300">·</span>
            <a
              href="/pickup?mode=track"
              onClick={(e) => onGoRoute(e, '/pickup?mode=track')}
              className="font-medium text-neutral-600 hover:text-neutral-950 hover:underline underline-offset-4"
            >
              Track pickup
            </a>
          </p>
        </div>

        <div className="w-full max-w-5xl mx-auto -mt-2 sm:-mt-4 bg-white overflow-hidden vd-hero-dissolve">
          <img
            src={STORE_IMAGES.heroStore}
            alt="VastraDesk garment care store counter and rack workflow"
            className="w-full h-auto max-h-[620px] object-contain mx-auto block select-none"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
          <div className="rounded-2xl border border-neutral-200 bg-[var(--vd-surface-alt)]/60 p-4 sm:p-5 flex items-start gap-3.5">
            <div className="w-8 h-8 rounded-xl bg-[var(--vd-accent-soft)] text-[var(--vd-accent)] font-extrabold text-xs flex items-center justify-center shrink-0 tabular-nums">
              01
            </div>
            <div className="space-y-0.5 min-w-0">
              <p className="text-sm font-bold text-neutral-950">15-sec counter intake</p>
              <p className="text-xs text-neutral-600 leading-relaxed">
                Digital receipts, GST slabs &amp; UPI QR
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-neutral-200 bg-[var(--vd-surface-alt)]/60 p-4 sm:p-5 flex items-start gap-3.5">
            <div className="w-8 h-8 rounded-xl bg-[var(--vd-accent-soft)] text-[var(--vd-accent)] font-extrabold text-xs flex items-center justify-center shrink-0 tabular-nums">
              02
            </div>
            <div className="space-y-0.5 min-w-0">
              <p className="text-sm font-bold text-neutral-950">Rack &amp; photo proof</p>
              <p className="text-xs text-neutral-600 leading-relaxed">
                Numbered slots &amp; clear pickup accountability
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-neutral-200 bg-[var(--vd-surface-alt)]/60 p-4 sm:p-5 flex items-start gap-3.5">
            <div className="w-8 h-8 rounded-xl bg-[var(--vd-accent-soft)] text-[var(--vd-accent)] font-extrabold text-xs flex items-center justify-center shrink-0 tabular-nums">
              03
            </div>
            <div className="space-y-0.5 min-w-0">
              <p className="text-sm font-bold text-neutral-950">Transactional WhatsApp</p>
              <p className="text-xs text-neutral-600 leading-relaxed">
                Opt-out compliant status &amp; due alerts
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export const CapabilitiesRevealSection: React.FC = () => {
  const sectionRef = useRef<HTMLElement | null>(null);
  const [activeChapterId, setActiveChapterId] = useState<string>(CAPABILITY_CHAPTERS[0].id);

  useEffect(() => {
    const root = sectionRef.current;
    if (!root) return;

    const revealEls = Array.from(root.querySelectorAll<HTMLElement>('.vd-reveal'));
    const chapterEls = Array.from(root.querySelectorAll<HTMLElement>('[data-chapter-id]'));

    if (typeof IntersectionObserver === 'undefined') {
      revealEls.forEach((el) => el.classList.add('is-visible'));
      return;
    }

    const revealObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            revealObserver.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -6% 0px' },
    );
    revealEls.forEach((el) => revealObserver.observe(el));

    const activeObserver = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0) {
          const id = visible[0].target.getAttribute('data-chapter-id');
          if (id) setActiveChapterId(id);
        }
      },
      { threshold: 0.35 },
    );
    chapterEls.forEach((el) => activeObserver.observe(el));

    return () => {
      revealObserver.disconnect();
      activeObserver.disconnect();
    };
  }, []);

  const jumpToChapter = (id: string) => {
    setActiveChapterId(id);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  return (
    <section ref={sectionRef} id="features" className="scroll-mt-20 py-14 sm:py-24 bg-white">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-12 sm:space-y-20">
        <div className="hidden lg:flex items-center justify-center py-2 px-3 rounded-full border border-neutral-200 bg-white/95 backdrop-blur sticky top-20 z-20">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {CAPABILITY_CHAPTERS.map((cap, idx) => {
              const isCurrent = cap.id === activeChapterId;
              return (
                <button
                  key={cap.id}
                  type="button"
                  onClick={() => jumpToChapter(cap.id)}
                  className={`px-3 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap transition ${
                    isCurrent
                      ? 'bg-[var(--vd-accent)] text-white'
                      : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950'
                  }`}
                >
                  0{idx + 1} · {cap.shortLabel}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-16 sm:space-y-28">
          {CAPABILITY_CHAPTERS.map((cap, idx) => (
            <article
              key={cap.id}
              id={cap.id}
              data-chapter-id={cap.id}
              className="scroll-mt-28 grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 lg:gap-14 items-center"
            >
              <div
                className={`vd-reveal lg:col-span-5 space-y-3 sm:space-y-4 ${
                  cap.reverse ? 'lg:order-2' : 'lg:order-1'
                }`}
              >
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--vd-accent)] tabular-nums">
                  {cap.step} · {cap.shortLabel}
                </p>
                <h2 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-neutral-950 tracking-tight leading-[1.12]">
                  {cap.title}
                </h2>
                <p className="text-sm sm:text-base text-neutral-600 leading-relaxed">
                  {cap.summary}
                </p>
                <p className="text-xs font-medium text-neutral-500 pt-3 border-t border-neutral-200">
                  {cap.detail}
                </p>
              </div>

              <div
                className={`vd-reveal lg:col-span-7 ${
                  cap.reverse ? 'lg:order-1' : 'lg:order-2'
                }`}
              >
                <div className="vd-art-frame">
                  <img
                    src={cap.imageSrc}
                    alt={cap.imageAlt}
                    loading={idx < 2 ? 'eager' : 'lazy'}
                    className="w-full aspect-[4/3] vd-art-img select-none"
                  />
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
};