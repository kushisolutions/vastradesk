import React, { useEffect, useMemo, useState } from 'react';
import { VastraDeskWordmark } from '../components/VastraDeskWordmark';
import { getPlanTierVisual, AppPlanTier } from '../lib/planTierTheme';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Camera,
  MessageSquare,
  ShieldCheck,
  Store,
  Mail,
  MapPin,
  Layers,
  Receipt,
  Sparkles,
  LogIn,
  QrCode,
  Send,
  ArrowLeft,
  CheckCheck,
} from 'lucide-react';

export type LegalRoute = '/privacy-policy' | '/terms' | '/refund-policy';
export type SectionId = 'home' | 'features' | 'workflow' | 'about' | 'pricing' | 'contact';

interface PublicSitePageProps {
  pathname: string;
  onNavigate: (path: string) => void;
}

const SUPPORT_EMAIL_LABEL = 'support@vastradesk.co.in';
const SUPPORT_EMAIL_HREF = 'mailto:laundry@vastradesk.co.in';

const ROTATING_PHRASES = [
  '15-Second Counter Billing',
  'Smart Rack & Bag Tracking',
  'Instant WhatsApp Receipts',
  'Garment Photo Proof',
];

const CAROUSEL_SLIDES = [
  {
    id: 'pos',
    badge: 'Screen 1 · Counter Billing',
    title: 'Order #ST01-0148 · Ananya Rao',
    subtitle: '+91 98490 XXXXX · Expected 13 Dec 2026',
    tag: 'Rack B-12',
  },
  {
    id: 'whatsapp',
    badge: 'Screen 2 · WhatsApp Alerts',
    title: 'Automated Customer Updates',
    subtitle: 'Created receipt link, rack pickup alert & delivery confirmation',
    tag: 'Meta Cloud API',
  },
  {
    id: 'racks',
    badge: 'Screen 3 · Orders & Racks',
    title: 'Live Rack & Status Tracking',
    subtitle: 'Assign rack slots and move orders from Received to Delivered',
    tag: '3 Active Orders',
  },
  {
    id: 'pricing',
    badge: 'Screen 4 · Services & Pricing',
    title: 'Custom Garment & Service Rate Card',
    subtitle: 'Custom store pricing, active service toggles & GST / express rules',
    tag: 'GST + Express',
  },
] as const;

type CarouselSlideId = (typeof CAROUSEL_SLIDES)[number]['id'];

const WA_ADDON_PACKS_DISPLAY = [
  { price: '₹100', messages: '300 msgs' },
  { price: '₹200', messages: '650 msgs' },
  { price: '₹300', messages: '1,050 msgs' },
] as const;

const HERO_STYLES = `
@keyframes vdWordEnter {
  0% {
    opacity: 0;
    transform: translate3d(0, 12px, 0);
    filter: blur(2px);
  }
  100% {
    opacity: 1;
    transform: translate3d(0, 0, 0);
    filter: blur(0);
  }
}

@keyframes vdGradientFlow {
  0% { background-position: 0% 50%; }
  50% { background-position: 100% 50%; }
  100% { background-position: 0% 50%; }
}

.vd-word-glide {
  display: inline-block;
  background-image: linear-gradient(90deg, #4f46e5, #6d28d9, #0284c7, #4f46e5);
  background-size: 220% 220%;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  -webkit-text-fill-color: transparent;
  animation:
    vdWordEnter 0.45s cubic-bezier(0.22, 1, 0.36, 1) both,
    vdGradientFlow 6s ease-in-out infinite;
  will-change: transform, opacity;
}

@media (prefers-reduced-motion: reduce) {
  .vd-word-glide {
    animation: none !important;
    transform: none !important;
    opacity: 1 !important;
    filter: none !important;
    background-image: none !important;
    color: #4f46e5 !important;
    -webkit-text-fill-color: #4f46e5 !important;
  }
}
`;

const SECTION_NAV: Array<{ id: SectionId; label: string }> = [
  { id: 'home', label: 'Home' },
  { id: 'features', label: 'Features' },
  { id: 'workflow', label: 'How It Works' },
  { id: 'about', label: 'About Us' },
  { id: 'pricing', label: 'Services & Pricing' },
  { id: 'contact', label: 'Contact Us' },
];

const LEGAL_LINKS: Array<{ path: LegalRoute; label: string }> = [
  { path: '/privacy-policy', label: 'Privacy Policy' },
  { path: '/terms', label: 'Terms & Conditions' },
  { path: '/refund-policy', label: 'Refund & Cancellation Policy' },
];

export const PublicSitePage: React.FC<PublicSitePageProps> = ({
  pathname,
  onNavigate,
}) => {
  const cleanPath = useMemo(
    () => (pathname || '/').replace(/\/+$/, '') || '/',
    [pathname],
  );

  const isLegalPage = (
    ['/privacy-policy', '/terms', '/refund-policy'] as string[]
  ).includes(cleanPath);

  const [activeSection, setActiveSection] = useState<SectionId>('home');
  const [selectedPlanForForm, setSelectedPlanForForm] = useState<string>('Growth (₹1,499/mo)');

  useEffect(() => {
    if (isLegalPage) return;

    const hashId = window.location.hash.replace('#', '') as SectionId;
    const pathToSection: Record<string, SectionId> = {
      '/about': 'about',
      '/pricing': 'pricing',
      '/contact': 'contact',
    };

    const targetId = hashId || pathToSection[cleanPath];
    if (targetId) {
      const timer = window.setTimeout(() => {
        const el = document.getElementById(targetId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          setActiveSection(targetId);
        }
      }, 60);
      return () => window.clearTimeout(timer);
    }
  }, [cleanPath, isLegalPage]);

  useEffect(() => {
    if (isLegalPage) return;

    const handleScroll = () => {
      const atBottom =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 48;

      if (atBottom) {
        setActiveSection('contact');
        return;
      }

      const scrollMarker = window.scrollY + 140;
      let current: SectionId = 'home';
      for (const item of SECTION_NAV) {
        const el = document.getElementById(item.id);
        if (el && el.offsetTop <= scrollMarker) {
          current = item.id;
        }
      }
      setActiveSection(current);
    };

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [isLegalPage]);

  const scrollToSection = (e: React.MouseEvent, id: SectionId) => {
    e.preventDefault();
    if (isLegalPage) {
      onNavigate(`/#${id}`);
      return;
    }
    const el = document.getElementById(id);
    if (el) {
      window.history.replaceState({}, '', id === 'home' ? '/' : `/#${id}`);
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setActiveSection(id);
    }
  };

  const goRoute = (e: React.MouseEvent, target: string) => {
    e.preventDefault();
    onNavigate(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleChoosePlan = (planLabel: string) => {
    setSelectedPlanForForm(planLabel);
    const el = document.getElementById('contact');
    if (el) {
      window.history.replaceState({}, '', '/#contact');
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setActiveSection('contact');
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <a
            href="#home"
            onClick={(e) => scrollToSection(e, 'home')}
            className="flex items-center gap-3 min-w-0 shrink-0"
          >
            <img
              src="/favicon.svg"
              alt="VastraDesk"
              className="w-9 h-9 rounded-xl object-contain border border-slate-200 bg-white p-1 shrink-0"
            />
            <div className="min-w-0">
              <p className="text-base tracking-tight leading-none whitespace-nowrap">
                <VastraDeskWordmark />
              </p>
              <p className="text-[11px] text-slate-500 truncate mt-0.5 whitespace-nowrap">
                By Kushvi Technologies
              </p>
            </div>
          </a>

          {/* Horizontal Scroll Menu */}
          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-1 bg-slate-100/90 p-1 rounded-2xl border border-slate-200/70"
          >
            {SECTION_NAV.map((item) => {
              const active = !isLegalPage && activeSection === item.id;
              return (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  onClick={(e) => scrollToSection(e, item.id)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
                    active
                      ? 'bg-white text-[#4F46E5] shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <a
              href="#contact"
              onClick={(e) => scrollToSection(e, 'contact')}
              className="hidden sm:inline-flex px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap transition"
            >
              Book Demo
            </a>
            <a
              href="/login"
              onClick={(e) => goRoute(e, '/login')}
              className="px-4 py-2 rounded-xl bg-[#4F46E5] hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shadow-xs transition"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" />
              <span>Store Sign In</span>
            </a>
          </div>
        </div>

        {/* Mobile Horizontal Scroll Nav */}
        <div className="flex lg:hidden items-center gap-1.5 px-4 py-2 border-t border-slate-100 overflow-x-auto bg-white">
          {SECTION_NAV.map((item) => {
            const active = !isLegalPage && activeSection === item.id;
            return (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={(e) => scrollToSection(e, item.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 whitespace-nowrap transition ${
                  active
                    ? 'bg-[#4F46E5] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {isLegalPage ? (
          <div>
            <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-8">
              <a
                href="/"
                onClick={(e) => goRoute(e, '/')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Vastra Desk Home</span>
              </a>
            </div>
            {cleanPath === '/privacy-policy' && <PrivacyPolicySection />}
            {cleanPath === '/terms' && <TermsSection />}
            {cleanPath === '/refund-policy' && <RefundPolicySection />}
          </div>
        ) : (
          <div>
            <HeroProductSection
              onNavigate={onNavigate}
              onScrollTo={scrollToSection}
            />
            <CapabilitiesSection />
            <WorkflowSection />
            <AboutSection onScrollTo={scrollToSection} />
            <PricingSection onSelectPlan={handleChoosePlan} />
            <ContactSection preselectedPlan={selectedPlanForForm} />
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="bg-slate-900 text-slate-300 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-12 gap-8">
          <div className="md:col-span-5 space-y-3">
            <div className="flex items-center gap-2.5">
              <img
                src="/favicon.svg"
                alt="VastraDesk"
                className="w-8 h-8 rounded-lg bg-white p-1 shrink-0"
              />
              <div>
                <p className="text-sm"><VastraDeskWordmark onDark /></p>
                <p className="text-[11px] text-slate-400">
                  Operated by Kushvi Technologies
                </p>
              </div>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed max-w-md">
              Counter billing, custom garment catalog management, rack tracking,
              digital receipts, and transactional WhatsApp order notifications for
              laundry and dry-cleaning stores.
            </p>
            <div className="pt-1 space-y-1.5 text-xs text-slate-400">
              <p className="flex items-start gap-2">
                <MapPin className="w-3.5 h-3.5 text-indigo-400 shrink-0 mt-0.5" />
                <span>
                  4-8/272, Bhadramma Nilayam, Bachupally Mandal, Medchal Malkajgiri
                  District, Hyderabad, Telangana - 500090
                </span>
              </p>
              <p className="flex items-center gap-2">
                <Mail className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                <a
                  href={SUPPORT_EMAIL_HREF}
                  className="hover:text-white underline"
                >
                  {SUPPORT_EMAIL_LABEL}
                </a>
              </p>
            </div>
          </div>

          <div className="md:col-span-3 space-y-2.5">
            <p className="text-xs font-bold uppercase tracking-wider text-white">
              Navigation
            </p>
            <ul className="space-y-2 text-xs">
              {SECTION_NAV.map((item) => (
                <li key={item.id}>
                  <a
                    href={`#${item.id}`}
                    onClick={(e) => scrollToSection(e, item.id)}
                    className="text-slate-400 hover:text-white transition"
                  >
                    {item.label}
                  </a>
                </li>
              ))}
              <li>
                <a
                  href="/login"
                  onClick={(e) => goRoute(e, '/login')}
                  className="text-indigo-400 hover:text-indigo-300 font-semibold transition"
                >
                  Store Owner &amp; Staff Login →
                </a>
              </li>
            </ul>
          </div>

          <div className="md:col-span-4 space-y-2.5">
            <p className="text-xs font-bold uppercase tracking-wider text-white">
              Legal &amp; Compliance
            </p>
            <ul className="space-y-2 text-xs">
              {LEGAL_LINKS.map((item) => (
                <li key={item.path}>
                  <a
                    href={item.path}
                    onClick={(e) => goRoute(e, item.path)}
                    className="text-slate-400 hover:text-white transition"
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
            <p className="text-[11px] text-slate-500 pt-2 leading-relaxed">
              VastraDesk provides B2B store management software. Garment cleaning,
              pressing, and delivery are fulfilled directly by participating stores.
            </p>
          </div>
        </div>

        <div className="border-t border-slate-800/80 py-4 px-4 sm:px-6">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-500">
            <p>© {new Date().getFullYear()} Kushvi Technologies. All rights reserved.</p>
            <p>
              Hyderabad, Telangana, India ·{' '}
              <a href={SUPPORT_EMAIL_HREF} className="hover:text-slate-300 underline">
                {SUPPORT_EMAIL_LABEL}
              </a>
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
};

/* ---------------- 1. HERO + LIVE SCREEN CAROUSEL ---------------- */

const HeroProductSection: React.FC<{
  onNavigate: (p: string) => void;
  onScrollTo: (e: React.MouseEvent, id: SectionId) => void;
}> = ({ onNavigate, onScrollTo }) => {
  const [phraseIndex, setPhraseIndex] = useState(0);
  const [slideIndex, setSlideIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setPhraseIndex((prev) => (prev + 1) % ROTATING_PHRASES.length);
    }, 2800);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % CAROUSEL_SLIDES.length);
    }, 3600);
    return () => window.clearInterval(timer);
  }, [paused]);

  const activeSlide = CAROUSEL_SLIDES[slideIndex];
  const activeSlideId: CarouselSlideId = activeSlide.id;

  const handlePrevSlide = () => {
    setSlideIndex((prev) => (prev - 1 + CAROUSEL_SLIDES.length) % CAROUSEL_SLIDES.length);
  };

  const handleNextSlide = () => {
    setSlideIndex((prev) => (prev + 1) % CAROUSEL_SLIDES.length);
  };

  return (
    <section
      id="home"
      className="scroll-mt-16 bg-gradient-to-b from-indigo-50/75 via-white to-[#F8FAFC] border-b border-slate-200/70"
    >
      <style>{HERO_STYLES}</style>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
        {/* Left Pitch */}
        <div className="lg:col-span-6 space-y-5">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-indigo-100/90 text-indigo-700 text-xs font-bold">
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>Store OS for Laundry &amp; Dry-Cleaning Counters</span>
          </div>

          <h1 className="text-3xl sm:text-4xl xl:text-[44px] font-extrabold text-slate-900 tracking-tight leading-[1.15]">
            <span className="block min-h-[1.2em]">
              <span key={ROTATING_PHRASES[phraseIndex]} className="vd-word-glide">
                {ROTATING_PHRASES[phraseIndex]}
              </span>
            </span>
            <span className="block text-slate-900 mt-1">
              Built for Garment Care Stores
            </span>
          </h1>

          <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl">
            Replace manual carbon slips with a fast counter POS. Bill garments in seconds,
            assign rack locations, record stain/condition photos, collect UPI payments, and
            send order updates on WhatsApp.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="px-6 py-3.5 rounded-2xl bg-[#4F46E5] hover:bg-indigo-700 text-white text-sm font-bold inline-flex items-center gap-2 shadow-xs transition"
            >
              <span>Sign In to Store Portal</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <a
              href="#pricing"
              onClick={(e) => onScrollTo(e, 'pricing')}
              className="px-6 py-3.5 rounded-2xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 text-sm font-bold transition"
            >
              View Plans &amp; Pricing
            </a>
          </div>

          <p className="text-xs text-slate-500 pt-1">
            Custom garment &amp; service rate card · Rack &amp; condition photo tracking · WhatsApp receipt &amp; pickup alerts
          </p>
        </div>

        {/* Right Live Screen Carousel */}
        <div
          className="lg:col-span-6"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
        >
          <div className="bg-white border border-slate-200/90 rounded-3xl shadow-xl shadow-indigo-500/10 ring-1 ring-slate-900/5 overflow-hidden">
            {/* Interactive App Preview Switcher Header */}
            <div className="px-4 py-3 bg-white border-b border-slate-200/80 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-extrabold shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    <span>Live Preview</span>
                  </span>
                  <span className="text-xs tracking-tight truncate">
                    <VastraDeskWordmark />
                  </span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={handlePrevSlide}
                    aria-label="Previous preview screen"
                    className="w-7 h-7 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold inline-flex items-center justify-center transition"
                  >
                    ‹
                  </button>
                  <button
                    type="button"
                    onClick={handleNextSlide}
                    aria-label="Next preview screen"
                    className="w-7 h-7 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold inline-flex items-center justify-center transition"
                  >
                    ›
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {CAROUSEL_SLIDES.map((s, idx) => {
                  const isCurrent = idx === slideIndex;
                  const shortName =
                    s.id === 'pos'
                      ? 'Counter POS'
                      : s.id === 'whatsapp'
                        ? 'WhatsApp'
                        : s.id === 'racks'
                          ? 'Orders & Racks'
                          : 'Rate Card';
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSlideIndex(idx)}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap shrink-0 transition ${
                        isCurrent
                          ? 'bg-[#4F46E5] text-white shadow-xs'
                          : 'bg-slate-100/80 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                      }`}
                    >
                      {shortName}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active Slide Body */}
            <div className="p-5 sm:p-6 bg-[#F8FAFC] min-h-[320px] flex flex-col justify-between gap-4">
              {activeSlideId === 'pos' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-extrabold text-slate-900">
                        {activeSlide.title}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {activeSlide.subtitle}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-[#4F46E5] text-[11px] font-bold shrink-0">
                      {activeSlide.tag}
                    </span>
                  </div>

                  <div className="bg-white rounded-2xl border border-slate-200/80 divide-y divide-slate-100 text-xs">
                    <div className="p-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 truncate">
                          Silk Saree · Dry Clean + Roll Press
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          1 pc · Condition photo attached
                        </p>
                      </div>
                      <span className="font-extrabold text-slate-900 tabular-nums shrink-0">
                        ₹320
                      </span>
                    </div>
                    <div className="p-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 truncate">
                          Men&apos;s Formal Shirt · Steam Iron
                        </p>
                        <p className="text-[11px] text-slate-500">3 pcs × ₹25</p>
                      </div>
                      <span className="font-extrabold text-slate-900 tabular-nums shrink-0">
                        ₹75
                      </span>
                    </div>
                    <div className="p-3 flex items-center justify-between gap-3 bg-amber-50/50">
                      <span className="font-semibold text-amber-800">
                        Express 24-Hr Priority
                      </span>
                      <span className="font-bold text-amber-800 tabular-nums shrink-0">
                        +₹40
                      </span>
                    </div>
                  </div>

                  <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-indigo-50 text-[#4F46E5] flex items-center justify-center shrink-0">
                        <QrCode className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold text-slate-500">
                          Total ₹435 · Advance ₹200 Paid
                        </p>
                        <p className="text-sm font-extrabold text-slate-900 tabular-nums">
                          Balance Due: <span className="text-emerald-700">₹235</span>
                        </p>
                      </div>
                    </div>

                    <span className="px-3 py-1.5 rounded-xl bg-[#4F46E5] text-white text-[11px] font-bold shrink-0">
                      Receipt Sent
                    </span>
                  </div>
                </div>
              )}

              {activeSlideId === 'whatsapp' && (
                <div className="bg-[#EFEAE2] -m-5 sm:-m-6 mb-0 p-5 sm:p-6 space-y-3 flex-1">
                  <div className="bg-white rounded-2xl rounded-tl-xs p-3.5 shadow-2xs space-y-1.5 text-xs text-slate-800">
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-emerald-700">
                        Order Created · #ST01-0148
                      </span>
                      <span className="text-[10px] text-slate-400">10:42 AM</span>
                    </div>
                    <p className="leading-relaxed">
                      Hi <strong>Ananya Rao</strong>, order <strong>#ST01-0148</strong> (4
                      pcs, Total <strong>₹435</strong>) is confirmed for{' '}
                      <strong>13 Dec 2026</strong>.
                    </p>
                    <p className="text-indigo-600 font-semibold underline">
                      vastradesk.co.in/track/ord_98a7f...
                    </p>
                    <div className="flex justify-end text-sky-500">
                      <CheckCheck className="w-4 h-4" />
                    </div>
                  </div>

                  <div className="bg-white rounded-2xl rounded-tl-xs p-3.5 shadow-2xs space-y-1.5 text-xs text-slate-800">
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-emerald-700">
                        Ready for Pickup · Rack B-12
                      </span>
                      <span className="text-[10px] text-slate-400">Delivered</span>
                    </div>
                    <p className="leading-relaxed">
                      Your garments for <strong>#ST01-0148</strong> are ready at{' '}
                      <strong>Rack B-12</strong>. Balance due: <strong>₹235</strong>.
                    </p>
                    <div className="flex justify-end text-sky-500">
                      <CheckCheck className="w-4 h-4" />
                    </div>
                  </div>
                </div>
              )}

              {activeSlideId === 'racks' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-extrabold text-slate-900">
                        {activeSlide.title}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {activeSlide.subtitle}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-bold shrink-0">
                      {activeSlide.tag}
                    </span>
                  </div>
                  <div className="bg-white rounded-2xl border border-slate-200/80 divide-y divide-slate-100 text-xs">
                    <div className="p-3 flex items-center justify-between gap-2">
                      <div>
                        <p className="font-bold text-slate-900">#ST01-0148 · Ananya Rao</p>
                        <p className="text-[11px] text-slate-500">4 pcs · Due ₹235</p>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-[#4F46E5] font-bold">
                        Ready · Rack B-12
                      </span>
                    </div>
                    <div className="p-3 flex items-center justify-between gap-2">
                      <div>
                        <p className="font-bold text-slate-900">#ST01-0147 · Karthik V</p>
                        <p className="text-[11px] text-slate-500">6 pcs · Paid ₹540</p>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 font-bold">
                        In Process
                      </span>
                    </div>
                    <div className="p-3 flex items-center justify-between gap-2">
                      <div>
                        <p className="font-bold text-slate-900">#ST01-0146 · Meera S</p>
                        <p className="text-[11px] text-slate-500">2 pcs · Settled</p>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-bold">
                        Delivered
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {activeSlideId === 'pricing' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-extrabold text-slate-900">
                        {activeSlide.title}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {activeSlide.subtitle}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-[#4F46E5] text-[11px] font-bold shrink-0">
                      {activeSlide.tag}
                    </span>
                  </div>
                  <div className="bg-white rounded-2xl border border-slate-200/80 divide-y divide-slate-100 text-xs">
                    <div className="p-3 flex items-center justify-between">
                      <div>
                        <p className="font-bold text-slate-900">Silk Saree · Dry Clean</p>
                        <p className="text-[11px] text-slate-500">Ethnic Wear · Active</p>
                      </div>
                      <span className="font-extrabold text-slate-900 tabular-nums">₹280</span>
                    </div>
                    <div className="p-3 flex items-center justify-between">
                      <div>
                        <p className="font-bold text-slate-900">Formal Shirt · Steam Iron</p>
                        <p className="text-[11px] text-slate-500">Menswear · Active</p>
                      </div>
                      <span className="font-extrabold text-slate-900 tabular-nums">₹25</span>
                    </div>
                    <div className="p-3 flex items-center justify-between bg-slate-50/70">
                      <span className="font-semibold text-slate-700">
                        Express Fee &amp; GST Slab
                      </span>
                      <span className="font-bold text-slate-900 tabular-nums">
                        ₹40 · Optional GST
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Carousel Dots */}
              <div className="pt-1 flex items-center justify-center gap-2">
                {CAROUSEL_SLIDES.map((s, idx) => {
                  const isCurrent = idx === slideIndex;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSlideIndex(idx)}
                      aria-label={`Show ${s.badge}`}
                      className={`h-2 rounded-full transition-all ${
                        isCurrent ? 'w-6 bg-[#4F46E5]' : 'w-2 bg-slate-300 hover:bg-slate-400'
                      }`}
                    />
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

/* ---------------- 2. CORE CAPABILITIES ---------------- */

const CapabilitiesSection: React.FC = () => {
  const features = [
    {
      icon: Layers,
      title: 'Custom Garment & Service Catalog',
      desc: 'Structure rates cleanly across categories, garment types, and services with custom per-store pricing overrides.',
    },
    {
      icon: Receipt,
      title: 'Fast Counter Billing & UPI QR',
      desc: 'Generate itemized bills with optional GST slabs, flat express fees, advance/balance tracking, and instant UPI QR codes.',
    },
    {
      icon: ClipboardList,
      title: 'Rack & Lifecycle Tracking',
      desc: 'Move orders smoothly from Received to In Process, Ready, and Delivered with rack tags so pickups take seconds.',
    },
    {
      icon: Camera,
      title: 'Garment Condition Photos',
      desc: 'Attach intake photos and stain or fabric notes directly to order items to keep store and customer expectations clear.',
    },
    {
      icon: MessageSquare,
      title: 'WhatsApp Order Notifications',
      desc: 'Send digital receipt links at billing, rack-ready pickup alerts, and delivery confirmations via WhatsApp.',
    },
    {
      icon: Store,
      title: 'Owner & Counter Staff Roles',
      desc: 'Separate store owner controls (pricing, GST, staff logins, reports) from everyday counter billing and rack updates.',
    },
  ];

  return (
    <section id="features" className="scroll-mt-20 py-16 sm:py-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-[#4F46E5]">
            Platform Capabilities
          </p>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Everything Your Counter &amp; Workshop Need
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Built for laundries, dry cleaners, saree rolling centers, and steam-press
            counters.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {features.map((f) => {
            const Icon = f.icon;
            return (
              <div
                key={f.title}
                className="bg-white border border-slate-200/80 hover:border-indigo-200 rounded-3xl p-6 shadow-2xs transition space-y-3"
              >
                <div className="w-10 h-10 rounded-xl bg-indigo-50 text-[#4F46E5] flex items-center justify-center">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-slate-900">{f.title}</h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {f.desc}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

/* ---------------- 3. HOW IT WORKS WORKFLOW ---------------- */

const WorkflowSection: React.FC = () => {
  const steps = [
    {
      step: '01',
      title: 'Drop-Off & Counter Bill',
      desc: 'Pick garments and services, log advance or UPI payment, attach optional stain notes or photos, and generate a digital receipt.',
    },
    {
      step: '02',
      title: 'Processing & Rack Tagging',
      desc: 'Track items across washing, dry cleaning, and steam pressing, then assign a rack slot (such as A-04 or B-12) when packed.',
    },
    {
      step: '03',
      title: 'Pickup Alert & Settlement',
      desc: 'Customers receive an automatic WhatsApp alert showing rack readiness and balance due for quick counter handover.',
    },
  ];

  return (
    <section
      id="workflow"
      className="scroll-mt-20 py-16 sm:py-20 bg-white border-y border-slate-200/80"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-[#4F46E5]">
            How It Works
          </p>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            From Garment Drop-Off to Rack Pickup
          </h2>
          <p className="text-sm text-slate-600">
            Fewer status calls at the counter and faster pickups during peak hours.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {steps.map((s) => (
            <div
              key={s.step}
              className="rounded-3xl border border-slate-200/90 bg-[#F8FAFC] p-6 space-y-3"
            >
              <span className="inline-block text-xs font-extrabold px-3 py-1 rounded-full bg-[#4F46E5] text-white tabular-nums">
                Step {s.step}
              </span>
              <h3 className="text-base font-bold text-slate-900 pt-1">{s.title}</h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                {s.desc}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

/* ---------------- 4. ABOUT US ---------------- */

const AboutSection: React.FC<{
  onScrollTo: (e: React.MouseEvent, id: SectionId) => void;
}> = ({ onScrollTo }) => (
  <section id="about" className="scroll-mt-20 py-16 sm:py-20">
    <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
      <div className="lg:col-span-7 space-y-5">
        <p className="text-xs font-bold uppercase tracking-wider text-[#4F46E5]">
          About Us
        </p>
        <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
          Built by Kushvi Technologies for Garment Care Stores
        </h2>
        <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
          <strong>VastraDesk</strong> is a cloud-based counter billing, rack management,
          and customer notification platform developed and operated by{' '}
          <strong>Kushvi Technologies</strong> in Hyderabad, Telangana, India.
        </p>
        <p className="text-sm text-slate-600 leading-relaxed">
          Garment care counters manage varied fabric treatments, delivery dates, and
          partial advances every day. VastraDesk organizes store rates into a custom
          catalog, pairs each order with rack locations and optional condition photos, and
          keeps customers informed with digital receipts and WhatsApp updates.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
          <div className="bg-white border border-slate-200/80 rounded-2xl p-4 space-y-1">
            <p className="text-xs font-bold text-slate-900">Store Owners</p>
            <p className="text-xs text-slate-600 leading-relaxed">
              Manage custom rates, GST options, express fees, staff logins, and reports.
            </p>
          </div>
          <div className="bg-white border border-slate-200/80 rounded-2xl p-4 space-y-1">
            <p className="text-xs font-bold text-slate-900">Counter Staff</p>
            <p className="text-xs text-slate-600 leading-relaxed">
              Create bills quickly, attach garment photos, assign racks, and update orders.
            </p>
          </div>
          <div className="bg-white border border-slate-200/80 rounded-2xl p-4 space-y-1">
            <p className="text-xs font-bold text-slate-900">Store Customers</p>
            <p className="text-xs text-slate-600 leading-relaxed">
              Receive digital receipts and rack-ready pickup updates on WhatsApp.
            </p>
          </div>
        </div>
      </div>

      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-3xl p-6 sm:p-7 shadow-2xs space-y-5">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#4F46E5]">
              Operating Entity
            </p>
            <p className="text-lg font-extrabold text-slate-900 mt-0.5">
              Kushvi Technologies
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold">
            B2B SaaS
          </span>
        </div>

        <ul className="space-y-3.5 text-xs text-slate-600">
          <li className="flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-[#4F46E5] shrink-0 mt-0.5" />
            <span className="leading-relaxed">
              <strong>Transactional Messaging:</strong> WhatsApp updates are sent only for
              active store orders (receipts, pickup readiness, and delivery) with opt-out
              support.
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <MapPin className="w-4 h-4 text-[#4F46E5] shrink-0 mt-0.5" />
            <span className="leading-relaxed">
              <strong>Headquarters:</strong> 4-8/272, Bhadramma Nilayam, Bachupally Mandal,
              Medchal Malkajgiri District, Hyderabad, Telangana - 500090
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <Mail className="w-4 h-4 text-[#4F46E5] shrink-0 mt-0.5" />
            <span>
              <strong>Support Email:</strong>{' '}
              <a
                href={SUPPORT_EMAIL_HREF}
                className="text-[#4F46E5] font-semibold underline"
              >
                {SUPPORT_EMAIL_LABEL}
              </a>
            </span>
          </li>
        </ul>

        <div className="pt-1">
          <a
            href="#contact"
            onClick={(e) => onScrollTo(e, 'contact')}
            className="w-full py-3 px-4 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition"
          >
            <span>Request Store Onboarding</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    </div>
  </section>
);

/* ---------------- 5. SERVICES & PRICING ---------------- */

const PricingSection: React.FC<{
  onSelectPlan: (planLabel: string) => void;
}> = ({ onSelectPlan }) => {
  const plans: Array<{
    tier: AppPlanTier;
    name: string;
    badge: string;
    price: string;
    period: string;
    label: string;
    featured?: boolean;
    desc: string;
    highlights: string[];
  }> = [
    {
      tier: 'STARTER',
      name: 'Starter',
      badge: 'Single Counter',
      price: '₹999',
      period: '/ month',
      label: 'Starter (₹999/mo)',
      desc: 'For neighborhood laundries and pressing counters starting digital billing.',
      highlights: [
        'Custom garment catalog & per-service shop rates',
        'Counter billing, digital receipts & UPI QR display',
        'Rack location tagging & order status workflow',
        'Up to 700 transactional WhatsApp updates / month',
        'Expanded monthly WhatsApp notification quota',
        'Owner + 1 counter staff login',
      ],
    },
    {
      tier: 'GROWTH',
      name: 'Growth',
      badge: 'Most Popular',
      price: '₹1,499',
      period: '/ month',
      label: 'Growth (₹1,499/mo)',
      featured: true,
      desc: 'For busy dry cleaners needing garment condition photo proof, higher WhatsApp volume, and team analytics.',
      highlights: [
        'Everything in Starter',
        'Garment condition photo attachments on orders',
        'Up to 2,000 transactional WhatsApp updates / month',
        'Expanded monthly WhatsApp notification quota',
        'Multiple counter staff logins & owner analytics reports',
      ],
    },
    {
      tier: 'PRO',
      name: 'Pro / High-Volume',
      badge: 'Multi-Counter',
      price: '₹2,499',
      period: '/ month',
      label: 'Pro / High-Volume (₹2,499/mo)',
      desc: 'For high-volume garment care operators and multi-counter outlets.',
      highlights: [
        'Everything in Growth',
        'Up to 3,000 transactional WhatsApp updates / month',
        'Expanded monthly WhatsApp notification quota',
        `Dedicated support via ${SUPPORT_EMAIL_LABEL}`,
      ],
    },
  ];

  return (
    <section
      id="pricing"
      className="scroll-mt-20 py-16 sm:py-20 bg-white border-y border-slate-200/80"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-[#4F46E5]">
            Services &amp; Merchant Pricing
          </p>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Simple, Transparent Plans for Your Store
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            VastraDesk provides B2B store management software. Physical garment cleaning,
            pressing, and retail order pricing are set directly by each store.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
          {plans.map((plan) => {
            const tv = getPlanTierVisual(plan.tier);
            return (
              <div
                key={plan.name}
                className={`h-full rounded-3xl p-6 sm:p-7 flex flex-col justify-between gap-6 border transition ${
                  plan.featured ? tv.cardSelectedClass : tv.cardClass
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
                      <span className="text-xl leading-none" aria-hidden="true">{tv.emoji}</span>
                      <span>{plan.name}</span>
                    </h3>
                    <span
                      className={`px-3 py-1 rounded-full text-[11px] font-bold shrink-0 ${tv.badgeClass}`}
                    >
                      {plan.badge}
                    </span>
                  </div>

                  <div className="tabular-nums">
                    <span className={`text-3xl font-extrabold ${tv.priceClass}`}>
                      {plan.price}
                    </span>
                    <span className="text-xs text-slate-500">
                      {' '}
                      {plan.period} (excl. taxes)
                    </span>
                  </div>

                  <p className="text-xs text-slate-700 leading-relaxed">{plan.desc}</p>

                  <ul className="space-y-2.5 pt-3 border-t border-slate-900/10 text-xs text-slate-700">
                    {plan.highlights.map((h) => (
                      <li key={h} className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span className="leading-relaxed">{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectPlan(plan.label)}
                  className={`w-full py-3 rounded-2xl text-xs font-bold transition shadow-xs ${tv.buttonClass}`}
                >
                  Select {plan.name}
                </button>
              </div>
            );
          })}
        </div>

        {/* WhatsApp Top-Up Packs */}
        <div className="rounded-2xl bg-[#F8FAFC] border border-slate-200/90 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-0.5">
            <p className="text-xs font-extrabold text-slate-900">
              Need Extra WhatsApp Notifications? Top-Up Packs for All Plans
            </p>
            <p className="text-xs text-slate-600">
              Add extra transactional WhatsApp message capacity anytime without changing your base plan.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2.5 shrink-0">
            {WA_ADDON_PACKS_DISPLAY.map((pack) => (
              <div
                key={pack.price}
                className="rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-center shadow-2xs"
              >
                <p className="text-xs font-extrabold text-[#4F46E5] tabular-nums">{pack.price}</p>
                <p className="text-[11px] font-bold text-slate-800 tabular-nums">{pack.messages}</p>
              </div>
            ))}
          </div>
        </div>

        <p className="text-xs text-slate-500">
          Need a guided trial or help importing a custom rate card? Reach us at{' '}
          <a
            href={SUPPORT_EMAIL_HREF}
            className="text-[#4F46E5] font-semibold underline"
          >
            {SUPPORT_EMAIL_LABEL}
          </a>
          .
        </p>
      </div>
    </section>
  );
};

/* ---------------- 6. CONTACT & ONBOARDING ---------------- */

const ContactSection: React.FC<{ preselectedPlan: string }> = ({ preselectedPlan }) => {
  const [storeName, setStoreName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [mobile, setMobile] = useState('');
  const [city, setCity] = useState('');
  const [plan, setPlan] = useState(preselectedPlan);
  const [notes, setNotes] = useState('');
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    setPlan(preselectedPlan);
  }, [preselectedPlan]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const subject = encodeURIComponent(
      `VastraDesk Store Onboarding Inquiry - ${storeName.trim() || 'New Store'}`,
    );
    const body = encodeURIComponent(
      [
        `Store Name: ${storeName.trim()}`,
        `Owner / Contact Name: ${ownerName.trim()}`,
        `Mobile / WhatsApp: ${mobile.trim()}`,
        `City: ${city.trim()}`,
        `Interested Plan: ${plan}`,
        notes.trim() ? `Notes: ${notes.trim()}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
    );
    setSubmitted(true);
    window.location.href = `mailto:laundry@vastradesk.co.in?subject=${subject}&body=${body}`;
  };

  return (
    <section id="contact" className="scroll-mt-20 py-16 sm:py-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Left Contact Details */}
        <div className="lg:col-span-5 space-y-6">
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-[#4F46E5]">
              Contact Us
            </p>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Get Started or Reach Support
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Contact us for store onboarding, plan questions, technical support, or
              customer privacy and opt-out requests.
            </p>
          </div>

          <div className="space-y-4">
            <div className="bg-white border border-slate-200 rounded-3xl p-5 flex items-start gap-4">
              <div className="w-10 h-10 rounded-2xl bg-indigo-50 text-[#4F46E5] flex items-center justify-center shrink-0">
                <Mail className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-slate-900">Email Support</p>
                <a
                  href={SUPPORT_EMAIL_HREF}
                  className="text-sm font-bold text-[#4F46E5] underline"
                >
                  {SUPPORT_EMAIL_LABEL}
                </a>
                <p className="text-[11px] text-slate-500">
                  Monday – Saturday, 10:00 AM – 6:30 PM IST
                </p>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-3xl p-5 flex items-start gap-4">
              <div className="w-10 h-10 rounded-2xl bg-indigo-50 text-[#4F46E5] flex items-center justify-center shrink-0">
                <MapPin className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-slate-900">Registered Office</p>
                <p className="text-xs text-slate-600 leading-relaxed">
                  <strong>Kushvi Technologies</strong>
                  <br />
                  4-8/272, Bhadramma Nilayam, Bachupally Mandal,
                  <br />
                  Medchal Malkajgiri District, Hyderabad, Telangana - 500090
                </p>
              </div>
            </div>
          </div>

          <p className="text-xs text-slate-500 leading-relaxed">
            Retail customers asking about a specific order should contact the store shown on
            their digital slip or email{' '}
            <a
              href={SUPPORT_EMAIL_HREF}
              className="text-[#4F46E5] font-semibold underline"
            >
              {SUPPORT_EMAIL_LABEL}
            </a>{' '}
            with their order number.
          </p>
        </div>

        {/* Right Onboarding Inquiry Form */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-2xs">
          <div className="space-y-1 mb-5">
            <h3 className="text-lg font-extrabold text-slate-900">
              Request Store Demo &amp; Onboarding
            </h3>
            <p className="text-xs text-slate-500">
              Share your store details to set up your catalog and counter login.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Laundry / Store Name *
                </label>
                <input
                  type="text"
                  required
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  placeholder="e.g., Sparkle Dry Cleaners"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Owner / Manager Name *
                </label>
                <input
                  type="text"
                  required
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder="Your full name"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Mobile / WhatsApp *
                </label>
                <input
                  type="tel"
                  required
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder="10-digit number"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  City / Area *
                </label>
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g., Hyderabad"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Preferred Plan
                </label>
                <select
                  value={plan}
                  onChange={(e) => setPlan(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
                >
                  <option value="Starter (₹999/mo)">Starter (₹999/mo)</option>
                  <option value="Growth (₹1,499/mo)">Growth (₹1,499/mo)</option>
                  <option value="Pro / High-Volume (₹2,499/mo)">
                    Pro / High-Volume (₹2,499/mo)
                  </option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Number of Counters or Requirements (Optional)
              </label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Daily order volume, number of counters, or catalog notes..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="text-xs text-slate-500">
                {submitted ? (
                  <span className="font-semibold text-emerald-700">
                    Opening your email client to {SUPPORT_EMAIL_LABEL}...
                  </span>
                ) : (
                  'All required fields are marked with *'
                )}
              </span>

              <button
                type="submit"
                className="px-6 py-3 rounded-2xl bg-[#4F46E5] hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 shadow-xs transition"
              >
                <Send className="w-4 h-4" />
                <span>Send Onboarding Request</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </section>
  );
};

/* ---------------- STANDALONE LEGAL SECTIONS ---------------- */

const PrivacyPolicySection: React.FC = () => (
  <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
    <div className="space-y-1.5">
      <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
        Legal &amp; Compliance
      </p>
      <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">
        Privacy Policy
      </h1>
      <p className="text-xs text-slate-500">
        Effective Date: December 2026 · Operated by Kushvi Technologies
      </p>
    </div>

    <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 space-y-5 text-xs sm:text-sm text-slate-600 leading-relaxed">
      <p>
        <strong>Kushvi Technologies</strong> (&ldquo;we&rdquo;, &ldquo;our&rdquo;, or
        &ldquo;us&rdquo;) operates <strong>VastraDesk</strong> (
        <code>https://www.vastradesk.co.in/</code>). This Privacy Policy explains how we
        collect, use, store, and protect information processed through our website and
        store management platform.
      </p>

      <div className="space-y-1.5">
        <h2 className="text-base font-bold text-slate-900">1. Information We Collect</h2>
        <ul className="list-disc pl-5 space-y-1">
          <li>
            <strong>Store &amp; Staff Account Details:</strong> Name, login mobile number,
            role, store name, address, optional GST details, express fee configuration,
            and UPI payment display details.
          </li>
          <li>
            <strong>Customer &amp; Order Records:</strong> Customer name, mobile/WhatsApp
            number, garment items, service rates, payment/advance records, expected delivery
            date, rack location, and optional garment photos or condition notes uploaded
            by store staff.
          </li>
          <li>
            <strong>Messaging &amp; Technical Logs:</strong> WhatsApp message delivery/status
            logs, authentication sessions, and essential security/error logs.
          </li>
        </ul>
      </div>

      <div className="space-y-1.5">
        <h2 className="text-base font-bold text-slate-900">2. How We Use Information</h2>
        <ul className="list-disc pl-5 space-y-1">
          <li>Provide counter billing, catalog rate management, rack tracking, and digital receipts.</li>
          <li>
            Send transactional WhatsApp notifications (order receipt, rack-ready pickup
            alert, and delivery confirmation) initiated by active store orders.
          </li>
          <li>Maintain security, prevent unauthorized access, and provide customer support.</li>
        </ul>
      </div>

      <div className="space-y-1.5">
        <h2 className="text-base font-bold text-slate-900">
          3. WhatsApp Business Policy &amp; Customer Opt-Out
        </h2>
        <p>
          Participating stores using VastraDesk must only send WhatsApp notifications to
          customers who have provided their number in connection with an order or service
          request. We do not sell personal data or use customer phone numbers for
          unrelated third-party advertising. Customers may opt out of WhatsApp order
          notifications at any time by informing the store or emailing{' '}
          <a
            href={SUPPORT_EMAIL_HREF}
            className="text-indigo-600 font-semibold underline"
          >
            {SUPPORT_EMAIL_LABEL}
          </a>
          .
        </p>
      </div>

      <div className="space-y-1.5">
        <h2 className="text-base font-bold text-slate-900">
          4. Data Retention, Security &amp; Contact
        </h2>
        <p>
          We use encrypted HTTPS transport, role-based access controls, and vetted cloud
          hosting/messaging infrastructure to safeguard data. For data access, correction,
          or deletion inquiries, contact <strong>Kushvi Technologies</strong> at{' '}
          <a
            href={SUPPORT_EMAIL_HREF}
            className="text-indigo-600 font-semibold underline"
          >
            {SUPPORT_EMAIL_LABEL}
          </a>{' '}
          or 4-8/272, Bhadramma Nilayam, Bachupally Mandal, Medchal Malkajgiri District,
          Hyderabad, Telangana - 500090.
        </p>
      </div>
    </div>
  </div>
);

const TermsSection: React.FC = () => (
  <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
    <div className="space-y-1.5">
      <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
        Legal &amp; Compliance
      </p>
      <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">
        Terms &amp; Conditions
      </h1>
      <p className="text-xs text-slate-500">
        Effective Date: December 2026 · Kushvi Technologies
      </p>
    </div>

    <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 space-y-5 text-xs sm:text-sm text-slate-600 leading-relaxed">
      <p>
        These Terms &amp; Conditions govern access to and use of <strong>VastraDesk</strong> (
        <code>https://www.vastradesk.co.in/</code>), operated by{' '}
        <strong>Kushvi Technologies</strong>.
      </p>

      <div className="space-y-1.5">
        <h2 className="text-base font-bold text-slate-900">1. Platform Scope</h2>
        <p>
          VastraDesk provides software tools for laundry and dry-cleaning stores to manage
          billing, pricing, rack locations, digital receipts, and order notifications.
          Kushvi Technologies does not perform physical garment cleaning, pressing, or
          doorstep pickup/delivery and is not a party to the service contract between a
          merchant store and its retail customer.
        </p>
      </div>

      <div className="space-y-1.5">
        <h2 className="text-base font-bold text-slate-900">
          2. Account &amp; Acceptable Use
        </h2>
        <p>
          Store owners and staff must safeguard account credentials and ensure all customer
          records, pricing, GST details, and garment photos uploaded to VastraDesk are
          accurate and lawfully collected. Users may not use VastraDesk or connected
          WhatsApp messaging for unsolicited bulk spam, deceptive content, or activities
          that violate WhatsApp&apos;s Business Policy or Commerce Policy.
        </p>
      </div>

      <div className="space-y-1.5">
        <h2 className="text-base font-bold text-slate-900">
          3. Subscription &amp; Service Availability
        </h2>
        <p>
          Store accounts are subject to their selected plan limits and monthly WhatsApp
          notification quotas. Kushvi Technologies reserves the right to suspend accounts
          that breach acceptable-use or messaging compliance standards.
        </p>
      </div>

      <div className="space-y-1.5">
        <h2 className="text-base font-bold text-slate-900">4. Contact Information</h2>
        <p>
          For questions regarding these terms, contact{' '}
          <a
            href={SUPPORT_EMAIL_HREF}
            className="text-indigo-600 font-semibold underline"
          >
            {SUPPORT_EMAIL_LABEL}
          </a>{' '}
          or write to Kushvi Technologies, 4-8/272, Bhadramma Nilayam, Bachupally Mandal,
          Medchal Malkajgiri District, Hyderabad, Telangana - 500090.
        </p>
      </div>
    </div>
  </div>
);

const RefundPolicySection: React.FC = () => (
  <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
    <div className="space-y-1.5">
      <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
        Legal &amp; Compliance
      </p>
      <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">
        Refund &amp; Cancellation Policy
      </h1>
      <p className="text-xs text-slate-500">
        Effective Date: December 2026 · Kushvi Technologies
      </p>
    </div>

    <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 space-y-5 text-xs sm:text-sm text-slate-600 leading-relaxed">
      <div className="space-y-1.5">
        <h2 className="text-base font-bold text-slate-900">
          1. Merchant Software Subscription Cancellation
        </h2>
        <p>
          Store owners subscribing to VastraDesk may cancel future subscription renewals at
          any time before the next billing cycle by emailing{' '}
          <a
            href={SUPPORT_EMAIL_HREF}
            className="text-indigo-600 font-semibold underline"
          >
            {SUPPORT_EMAIL_LABEL}
          </a>
          . Upon cancellation, no subsequent renewal charges will be billed, and store
          access remains active through the end of the current paid period.
        </p>
      </div>

      <div className="space-y-1.5">
        <h2 className="text-base font-bold text-slate-900">2. Subscription Refunds</h2>
        <p>
          Software subscription fees already paid for an active billing period are
          generally non-refundable once platform access or WhatsApp messaging quota has
          been provisioned, except in cases of verified duplicate billing, technical
          overcharge, or where required by applicable Indian law. Approved refunds are
          processed back to the original payment method within 5–7 business days.
        </p>
      </div>

      <div className="space-y-1.5">
        <h2 className="text-base font-bold text-slate-900">
          3. Retail Garment Order Refunds &amp; Adjustments
        </h2>
        <p>
          Payments, advances, express charges, and refunds for physical laundry or
          dry-cleaning orders are handled directly by the participating store that issued
          the order receipt. Customers may contact the store listed on their receipt or
          email{' '}
          <a
            href={SUPPORT_EMAIL_HREF}
            className="text-indigo-600 font-semibold underline"
          >
            {SUPPORT_EMAIL_LABEL}
          </a>{' '}
          for assistance reaching the store.
        </p>
      </div>
    </div>
  </div>
);