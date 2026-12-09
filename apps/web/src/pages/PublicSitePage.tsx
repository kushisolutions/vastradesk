import React, { useEffect, useMemo, useState } from 'react';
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
} from 'lucide-react';

export type PublicRoute =
  | '/'
  | '/about'
  | '/pricing'
  | '/contact'
  | '/privacy-policy'
  | '/terms'
  | '/refund-policy';

interface PublicSitePageProps {
  pathname: string;
  onNavigate: (path: string) => void;
}

const ROTATING_PHRASES = [
  'Counter Billing & Receipts',
  'Rack & Order Tracking',
  'WhatsApp Order Alerts',
  'Garment Condition Photos',
];

const HERO_STYLES = `
@keyframes vdWordEnter {
  0% {
    opacity: 0;
    transform: translate3d(0, 18px, 0) scale(0.98);
    filter: blur(2px);
  }
  100% {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
    filter: blur(0);
  }
}

@keyframes vdGradientFlow {
  0% {
    background-position: 0% 50%;
  }
  50% {
    background-position: 100% 50%;
  }
  100% {
    background-position: 0% 50%;
  }
}

@keyframes vdPillDrift {
  0%, 100% {
    transform: translate3d(0, 0, 0);
  }
  50% {
    transform: translate3d(4px, -2px, 0);
  }
}

.vd-word-glide {
  display: inline-block;
  background-image: linear-gradient(90deg, #4f46e5, #7c3aed, #0284c7, #4f46e5);
  background-size: 220% 220%;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  -webkit-text-fill-color: transparent;
  animation:
    vdWordEnter 0.52s cubic-bezier(0.22, 1, 0.36, 1) both,
    vdGradientFlow 5s ease-in-out infinite;
  will-change: transform, opacity;
}

.vd-badge-float {
  animation: vdPillDrift 3.6s ease-in-out infinite;
}

@media (prefers-reduced-motion: reduce) {
  .vd-word-glide,
  .vd-badge-float {
    animation: none !important;
    transform: none !important;
    opacity: 1 !important;
    filter: none !important;
  }
  .vd-word-glide {
    background-image: none !important;
    color: #4f46e5 !important;
    -webkit-text-fill-color: #4f46e5 !important;
  }
}
`;

const NAV_LINKS: Array<{ path: PublicRoute; label: string }> = [
  { path: '/', label: 'Home' },
  { path: '/about', label: 'About Us' },
  { path: '/pricing', label: 'Services & Pricing' },
  { path: '/contact', label: 'Contact Us' },
];

const LEGAL_LINKS: Array<{ path: PublicRoute; label: string }> = [
  { path: '/privacy-policy', label: 'Privacy Policy' },
  { path: '/terms', label: 'Terms & Conditions' },
  { path: '/refund-policy', label: 'Refund & Cancellation Policy' },
];

export const PublicSitePage: React.FC<PublicSitePageProps> = ({
  pathname,
  onNavigate,
}) => {
  const activeRoute: PublicRoute = useMemo(() => {
    const clean = (pathname || '/').replace(/\/+$/, '') || '/';
    const valid: PublicRoute[] = [
      '/',
      '/about',
      '/pricing',
      '/contact',
      '/privacy-policy',
      '/terms',
      '/refund-policy',
    ];
    return valid.includes(clean as PublicRoute) ? (clean as PublicRoute) : '/';
  }, [pathname]);

  const go = (e: React.MouseEvent, target: string) => {
    e.preventDefault();
    onNavigate(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Public Navigation */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <a
            href="/"
            onClick={(e) => go(e, '/')}
            className="flex items-center gap-3 min-w-0"
          >
            <img
              src="/favicon.svg"
              alt="VastraDesk"
              className="w-9 h-9 rounded-xl object-contain border border-slate-200 bg-white p-1 shrink-0"
            />
            <div className="min-w-0">
              <p className="text-base font-bold text-slate-900 tracking-tight leading-none">
                VastraDesk
              </p>
              <p className="text-[11px] text-slate-500 truncate mt-0.5">
                By Kushvi Technologies
              </p>
            </div>
          </a>

          <nav className="hidden md:flex items-center gap-1">
            {NAV_LINKS.map((item) => {
              const active = activeRoute === item.path;
              return (
                <a
                  key={item.path}
                  href={item.path}
                  onClick={(e) => go(e, item.path)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
                    active
                      ? 'bg-indigo-50 text-indigo-700'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <a
              href="/login"
              onClick={(e) => go(e, '/login')}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm transition"
            >
              <LogIn className="w-3.5 h-3.5" />
              Store Sign In
            </a>
          </div>
        </div>

        {/* Mobile Nav */}
        <div className="flex md:hidden items-center gap-1 px-4 py-2 border-t border-slate-100 overflow-x-auto bg-white">
          {NAV_LINKS.map((item) => {
            const active = activeRoute === item.path;
            return (
              <a
                key={item.path}
                href={item.path}
                onClick={(e) => go(e, item.path)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 ${
                  active
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </div>
      </header>

      {/* Main Public Content */}
      <main className="flex-1">
        {activeRoute === '/' && <HomeSection onNavigate={onNavigate} />}
        {activeRoute === '/about' && <AboutSection onNavigate={onNavigate} />}
        {activeRoute === '/pricing' && <PricingSection onNavigate={onNavigate} />}
        {activeRoute === '/contact' && <ContactSection />}
        {activeRoute === '/privacy-policy' && <PrivacyPolicySection />}
        {activeRoute === '/terms' && <TermsSection />}
        {activeRoute === '/refund-policy' && <RefundPolicySection />}
      </main>

      {/* Comprehensive Meta-Compliant Footer */}
      <footer className="bg-slate-900 text-slate-300 border-t border-slate-800 mt-16">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-12 gap-8">
          <div className="md:col-span-5 space-y-3">
            <div className="flex items-center gap-2.5">
              <img
                src="/favicon.svg"
                alt="VastraDesk"
                className="w-8 h-8 rounded-lg bg-white p-1"
              />
              <div>
                <p className="text-sm font-bold text-white">VastraDesk</p>
                <p className="text-[11px] text-slate-400">
                  Operated by Kushvi Technologies
                </p>
              </div>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Counter billing, 4-level garment catalog management, rack tracking,
              digital receipts, and transactional WhatsApp order notifications for
              laundry and dry-cleaning stores.
            </p>
            <div className="pt-1 space-y-1.5 text-xs text-slate-400">
              <p className="flex items-start gap-2">
                <MapPin className="w-3.5 h-3.5 text-indigo-400 shrink-0 mt-0.5" />
                <span>
                  4-8/272, Sri Sai Nagar, Bachupally Mandal, Medchal Malkajgiri
                  District, Hyderabad, Telangana - 500090
                </span>
              </p>
              <p className="flex items-center gap-2">
                <Mail className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                <a
                  href="mailto:support@vastradesk.co.in"
                  className="hover:text-white underline"
                >
                  support@vastradesk.co.in
                </a>
              </p>
            </div>
          </div>

          <div className="md:col-span-3 space-y-2.5">
            <p className="text-xs font-bold uppercase tracking-wider text-white">
              Platform
            </p>
            <ul className="space-y-2 text-xs">
              {NAV_LINKS.map((item) => (
                <li key={item.path}>
                  <a
                    href={item.path}
                    onClick={(e) => go(e, item.path)}
                    className="text-slate-400 hover:text-white transition"
                  >
                    {item.label}
                  </a>
                </li>
              ))}
              <li>
                <a
                  href="/login"
                  onClick={(e) => go(e, '/login')}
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
                    onClick={(e) => go(e, item.path)}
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
          <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-500">
            <p>© {new Date().getFullYear()} Kushvi Technologies. All rights reserved.</p>
            <p>Hyderabad, Telangana, India · support@vastradesk.co.in</p>
          </div>
        </div>
      </footer>
    </div>
  );
};

/* ---------------- HOME ---------------- */

const HomeSection: React.FC<{ onNavigate: (p: string) => void }> = ({ onNavigate }) => {
  const [phraseIndex, setPhraseIndex] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setPhraseIndex((prev) => (prev + 1) % ROTATING_PHRASES.length);
    }, 2600);
    return () => window.clearInterval(timer);
  }, []);

  const features = [
    {
      icon: Layers,
      title: '4-Level Garment Catalog',
      desc: 'Organize pricing cleanly across Garment Category → Garment Type → Garment Service → Shop-Specific Pricing with custom store rates.',
    },
    {
      icon: Receipt,
      title: 'Fast Counter Billing & Receipts',
      desc: 'Generate itemized bills with optional GST, flat express service fees, advance/balance tracking, UPI QR payment codes, and printable customer slips.',
    },
    {
      icon: ClipboardList,
      title: 'Rack & Order Lifecycle Tracking',
      desc: 'Track every garment bag from Received → In Process → Ready → Delivered with rack locations so counter pickups take seconds.',
    },
    {
      icon: Camera,
      title: 'Garment Condition Photos',
      desc: 'Attach optional intake photos and stain/fabric notes directly on customer bills to maintain transparency between stores and customers.',
    },
    {
      icon: MessageSquare,
      title: 'WhatsApp Order & Pickup Alerts',
      desc: 'Send requested digital receipt links, rack-ready pickup notifications, and delivery confirmations via WhatsApp.',
    },
    {
      icon: Store,
      title: 'Role-Based Store & Staff Access',
      desc: 'Separate Store Owner controls (pricing, GST, staff logins, reports) from Counter Staff billing & rack operations.',
    },
  ];

  return (
    <div className="space-y-16 pb-6">
      {/* Hero */}
      <section className="bg-gradient-to-b from-indigo-50/70 via-white to-slate-50 border-b border-slate-200/70">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-5">
            <style>{HERO_STYLES}</style>
            <span className="vd-badge-float inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-100 text-indigo-700 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5" />
              Software for Laundry &amp; Dry-Cleaning Businesses
            </span>

            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-slate-900 tracking-tight leading-[1.16]">
              <span className="block min-h-[1.2em] overflow-hidden">
                <span
                  key={ROTATING_PHRASES[phraseIndex]}
                  className="vd-word-glide"
                >
                  {ROTATING_PHRASES[phraseIndex]}
                </span>
              </span>
              <span className="block text-slate-800 mt-1">
                for Garment Care Stores
              </span>
            </h1>

            <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
              <strong>VastraDesk</strong>, developed and operated by{' '}
              <strong>Kushvi Technologies</strong>, helps dry cleaners, laundries, and
              steam-press counters bill garments in seconds, assign rack locations,
              document garment condition photos, and share real-time order updates with
              customers via WhatsApp.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('/login')}
                className="px-5 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center gap-2 shadow-sm transition"
              >
                Sign In to Store Portal
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/pricing')}
                className="px-5 py-3 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 text-sm font-semibold transition"
              >
                View Plans &amp; Capabilities
              </button>
            </div>
          </div>

          {/* Right Summary Card */}
          <div className="lg:col-span-5 bg-white border border-slate-200/90 rounded-3xl p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
                  Business Overview
                </p>
                <p className="text-base font-bold text-slate-900 mt-0.5">
                  Kushvi Technologies
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-semibold">
                B2B SaaS Platform
              </span>
            </div>

            <ul className="space-y-2.5 text-xs text-slate-600">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Who We Serve:</strong> Laundry shops, dry-cleaning counters,
                  and garment care operators (and their end customers tracking receipts).
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  <strong>WhatsApp Use Case:</strong> Transactional order receipts,
                  rack-ready pickup alerts, and delivery confirmations requested at billing.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Headquarters:</strong> Bachupally Mandal, Hyderabad, Telangana - 500090
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Support:</strong>{' '}
                  <a
                    href="mailto:support@vastradesk.co.in"
                    className="text-indigo-600 font-semibold underline"
                  >
                    support@vastradesk.co.in
                  </a>
                </span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* Core Capabilities Grid */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8">
        <div className="max-w-2xl">
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
            Built for Daily Garment Care Operations
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Everything a neighborhood laundry or multi-counter dry cleaner needs from garment
            drop-off to rack pickup.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {features.map((f) => {
            const Icon = f.icon;
            return (
              <div
                key={f.title}
                className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-2xs space-y-2.5"
              >
                <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-bold text-slate-900">{f.title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{f.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* WhatsApp Compliance Notice Banner */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-1.5 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600">
              <ShieldCheck className="w-4 h-4" />
              Transparent Customer Communication &amp; Data Protection
            </div>
            <h3 className="text-lg font-bold text-slate-900">
              Order-Linked Digital Receipts &amp; Policy Disclosures
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              VastraDesk sends WhatsApp order updates strictly for active garment service
              orders and supports customer opt-out and privacy requests at{' '}
              <a
                href="mailto:support@vastradesk.co.in"
                className="text-indigo-600 font-semibold underline"
              >
                support@vastradesk.co.in
              </a>
              .
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('/privacy-policy')}
              className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/contact')}
              className="px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
            >
              Contact Support
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};

/* ---------------- ABOUT US ---------------- */

const AboutSection: React.FC<{ onNavigate: (p: string) => void }> = ({ onNavigate }) => (
  <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-8">
    <div className="space-y-2">
      <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
        About Us
      </p>
      <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">
        About Kushvi Technologies &amp; VastraDesk
      </h1>
      <p className="text-sm text-slate-600 leading-relaxed">
        <strong>VastraDesk</strong> is a cloud-based counter billing, rack management, and
        customer notification platform developed and operated by{' '}
        <strong>Kushvi Technologies</strong> in Hyderabad, Telangana, India.
      </p>
    </div>

    <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 space-y-6 text-sm text-slate-600 leading-relaxed">
      <div className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">What Our Platform Does</h2>
        <p>
          Traditional laundry and dry-cleaning counters often rely on paper slips, manual
          rate books, and phone calls to let customers know when garments are ready.
          VastraDesk replaces manual counter workflows with a structured 4-level service
          catalog (Garment Category, Garment Type, Garment Service, and Shop-Specific
          Pricing), rack location tagging, optional garment condition photos, and live
          digital order tracking links.
        </p>
      </div>

      <div className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">Who Our Customers Are</h2>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong>Laundry &amp; Dry-Cleaning Business Owners:</strong> Configure store
            rate cards, optional GST settings, express service fees, UPI QR collection,
            staff accounts, and store performance reports.
          </li>
          <li>
            <strong>Counter &amp; Workshop Staff:</strong> Create bills quickly, record
            garment notes/photos, assign rack numbers, and mark orders ready or delivered.
          </li>
          <li>
            <strong>End Customers of Participating Stores:</strong> View itemized digital
            receipts, check garment readiness, and receive order updates via WhatsApp.
          </li>
        </ul>
      </div>

      <div className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">Business Identity &amp; Location</h2>
        <p>
          <strong>Operating Entity:</strong> Kushvi Technologies
          <br />
          <strong>Address:</strong> 4-8/272, Sri Sai Nagar, Bachupally Mandal, Medchal
          Malkajgiri District, Hyderabad, Telangana - 500090
          <br />
          <strong>Official Email:</strong>{' '}
          <a
            href="mailto:support@vastradesk.co.in"
            className="text-indigo-600 font-semibold underline"
          >
            support@vastradesk.co.in
          </a>
        </p>
      </div>

      <div className="pt-2 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => onNavigate('/pricing')}
          className="px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
        >
          Explore Services &amp; Pricing
        </button>
        <button
          type="button"
          onClick={() => onNavigate('/contact')}
          className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Contact Us
        </button>
      </div>
    </div>
  </div>
);

/* ---------------- SERVICES & PRICING ---------------- */

const PricingSection: React.FC<{ onNavigate: (p: string) => void }> = ({ onNavigate }) => {
  const plans = [
    {
      name: 'Starter',
      badge: 'Single Counter',
      price: '₹999',
      period: '/ month',
      desc: 'For neighborhood laundries and pressing counters starting digital billing.',
      highlights: [
        '4-level garment catalog with custom shop rates',
        'Counter billing, digital receipts & UPI QR display',
        'Rack location tagging & order status workflow',
        'Up to 800 transactional WhatsApp updates / month',
        'Owner + 1 counter staff login',
      ],
    },
    {
      name: 'Growth',
      badge: 'Most Popular',
      price: '₹1,499',
      period: '/ month',
      featured: true,
      desc: 'For busy dry cleaners needing garment photo proof, GST options, and team roles.',
      highlights: [
        'Everything in Starter',
        'Garment condition photo attachments on orders',
        'Optional GST & configurable flat Express fee rules',
        'Up to 2,500 transactional WhatsApp updates / month',
        'Multiple counter staff logins & Owner analytics reports',
      ],
    },
    {
      name: 'Pro / High-Volume',
      badge: 'Multi-Counter',
      price: '₹2,499',
      period: '/ month',
      desc: 'For high-volume garment care operators and multi-counter outlets.',
      highlights: [
        'Everything in Growth',
        'Expanded monthly WhatsApp notification quota',
        'Priority onboarding & catalog setup assistance',
        'Dedicated account support via support@vastradesk.co.in',
      ],
    },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 space-y-10">
      <div className="max-w-2xl space-y-2">
        <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
          Services &amp; Merchant Pricing
        </p>
        <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">
          Software Plans for Laundry &amp; Dry-Cleaning Stores
        </h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          VastraDesk provides B2B SaaS store management software. Physical garment cleaning,
          pressing, and customer order pricing are managed directly by each participating
          merchant store.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {plans.map((plan) => (
          <div
            key={plan.name}
            className={`rounded-3xl p-6 flex flex-col justify-between gap-6 border ${
              plan.featured
                ? 'bg-white border-indigo-600 ring-2 ring-indigo-600/15 shadow-md'
                : 'bg-white border-slate-200/90 shadow-2xs'
            }`}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-900">{plan.name}</h2>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                    plan.featured
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {plan.badge}
                </span>
              </div>

              <div className="tabular-nums">
                <span className="text-3xl font-extrabold text-slate-900">
                  {plan.price}
                </span>
                <span className="text-xs text-slate-500"> {plan.period} (excl. applicable taxes)</span>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed">{plan.desc}</p>

              <ul className="space-y-2.5 pt-2 border-t border-slate-100 text-xs text-slate-700">
                {plan.highlights.map((h) => (
                  <li key={h} className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('/contact')}
              className={`w-full py-3 rounded-xl text-xs font-semibold transition ${
                plan.featured
                  ? 'bg-indigo-600 hover:bg-indigo-700 text-white'
                  : 'bg-slate-900 hover:bg-slate-800 text-white'
              }`}
            >
              Request Store Onboarding
            </button>
          </div>
        ))}
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-5 text-xs text-slate-600 leading-relaxed">
        <strong>Free Trial &amp; Custom Store Setup:</strong> New stores can request a guided
        trial and catalog setup by contacting{' '}
        <a
          href="mailto:support@vastradesk.co.in"
          className="text-indigo-600 font-semibold underline"
        >
          support@vastradesk.co.in
        </a>
        . All WhatsApp notifications sent through VastraDesk must comply with WhatsApp&apos;s
        Business Policy and transactional messaging rules.
      </div>
    </div>
  );
};

/* ---------------- CONTACT US ---------------- */

const ContactSection: React.FC = () => (
  <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-8">
    <div className="space-y-2">
      <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
        Contact Us
      </p>
      <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">
        Contact Kushvi Technologies (VastraDesk)
      </h1>
      <p className="text-sm text-slate-600">
        Reach out for store onboarding, subscription inquiries, technical support, or
        privacy/opt-out assistance.
      </p>
    </div>

    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      <div className="bg-white border border-slate-200 rounded-3xl p-6 space-y-4">
        <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
          <Mail className="w-5 h-5" />
        </div>
        <h2 className="text-base font-bold text-slate-900">Email Support</h2>
        <p className="text-xs text-slate-600 leading-relaxed">
          For merchant onboarding, billing questions, technical help, or customer data/opt-out
          requests:
        </p>
        <p className="text-sm font-bold text-indigo-600">
          <a href="mailto:support@vastradesk.co.in" className="underline">
            support@vastradesk.co.in
          </a>
        </p>
        <p className="text-[11px] text-slate-500">
          Support Hours: Monday – Saturday, 10:00 AM – 6:30 PM IST
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-3xl p-6 space-y-4">
        <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
          <MapPin className="w-5 h-5" />
        </div>
        <h2 className="text-base font-bold text-slate-900">Registered Office Address</h2>
        <p className="text-xs text-slate-600 leading-relaxed">
          <strong>Kushvi Technologies</strong>
          <br />
          4-8/272, Sri Sai Nagar, Bachupally Mandal,
          <br />
          Medchal Malkajgiri District,
          <br />
          Hyderabad, Telangana - 500090, India
        </p>
      </div>
    </div>

    <div className="bg-slate-100/80 border border-slate-200 rounded-2xl p-5 text-xs text-slate-600 leading-relaxed">
      <strong>Customer Garment Order Queries:</strong> If you are a retail customer asking
      about a specific garment order, delivery timing, or garment care issue, please contact
      the store shown on your digital receipt or write to{' '}
      <a
        href="mailto:support@vastradesk.co.in"
        className="text-indigo-600 font-semibold underline"
      >
        support@vastradesk.co.in
      </a>{' '}
      with your order number so we can assist you.
    </div>
  </div>
);

/* ---------------- PRIVACY POLICY ---------------- */

const PrivacyPolicySection: React.FC = () => (
  <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-6">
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
            href="mailto:support@vastradesk.co.in"
            className="text-indigo-600 font-semibold underline"
          >
            support@vastradesk.co.in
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
            href="mailto:support@vastradesk.co.in"
            className="text-indigo-600 font-semibold underline"
          >
            support@vastradesk.co.in
          </a>{' '}
          or 4-8/272, Sri Sai Nagar, Bachupally Mandal, Medchal Malkajgiri District,
          Hyderabad, Telangana - 500090.
        </p>
      </div>
    </div>
  </div>
);

/* ---------------- TERMS & CONDITIONS ---------------- */

const TermsSection: React.FC = () => (
  <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-6">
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
            href="mailto:support@vastradesk.co.in"
            className="text-indigo-600 font-semibold underline"
          >
            support@vastradesk.co.in
          </a>{' '}
          or write to Kushvi Technologies, 4-8/272, Sri Sai Nagar, Bachupally Mandal,
          Medchal Malkajgiri District, Hyderabad, Telangana - 500090.
        </p>
      </div>
    </div>
  </div>
);

/* ---------------- REFUND & CANCELLATION POLICY ---------------- */

const RefundPolicySection: React.FC = () => (
  <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-6">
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
            href="mailto:support@vastradesk.co.in"
            className="text-indigo-600 font-semibold underline"
          >
            support@vastradesk.co.in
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
            href="mailto:support@vastradesk.co.in"
            className="text-indigo-600 font-semibold underline"
          >
            support@vastradesk.co.in
          </a>{' '}
          for assistance reaching the store.
        </p>
      </div>
    </div>
  </div>
);