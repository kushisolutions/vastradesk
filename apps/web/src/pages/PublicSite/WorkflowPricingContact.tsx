import React, { useEffect, useState } from 'react';
import { CheckCircle2, Mail, MapPin, Send, Check } from 'lucide-react';
import { getPlanTierVisual, type AppPlanTier } from '../../lib/planTierTheme';
import {
  ONBOARDING_API_URL,
  SUPPORT_EMAIL_HREF,
  SUPPORT_EMAIL_LABEL,
  WA_ADDON_PACKS_DISPLAY,
} from './types';

export const PricingSection: React.FC<{
  onSelectPlan: (planLabel: string) => void;
}> = ({ onSelectPlan }) => {
  const plans: Array<{
    tier: Extract<AppPlanTier, 'STARTER' | 'GROWTH' | 'PRO'>;
    name: string;
    badge: string;
    price: string;
    label: string;
    featured?: boolean;
    desc: string;
    bullets: string[];
  }> = [
    {
      tier: 'STARTER',
      name: 'Starter',
      badge: 'Single Counter',
      price: '₹999',
      label: 'Starter (₹999/mo)',
      desc: 'For neighborhood laundries and pressing counters starting digital billing.',
      bullets: [
        'Custom garment catalog & per-service shop rates',
        'Counter billing, digital receipts & UPI QR display',
        'Rack location tagging & order status workflow',
        'Up to 700 transactional WhatsApp updates / month',
        'Owner + 1 counter staff login',
      ],
    },
    {
      tier: 'GROWTH',
      name: 'Growth',
      badge: 'Most Popular',
      price: '₹1,499',
      label: 'Growth (₹1,499/mo)',
      featured: true,
      desc: 'For busy dry cleaners needing garment condition photo proof, higher WhatsApp volume, and team analytics.',
      bullets: [
        'Everything in Starter',
        'Garment condition photo attachments on orders',
        'Up to 2,000 transactional WhatsApp updates / month',
        'Multiple counter staff logins & owner analytics reports',
      ],
    },
    {
      tier: 'PRO',
      name: 'Pro / High-Volume',
      badge: 'Multi-Counter',
      price: '₹2,499',
      label: 'Pro / High-Volume (₹2,499/mo)',
      desc: 'For high-volume garment care operators and multi-counter outlets.',
      bullets: [
        'Everything in Growth',
        'Up to 3,000 transactional WhatsApp updates / month',
        `Dedicated support via ${SUPPORT_EMAIL_LABEL}`,
      ],
    },
  ];

  const workflowSteps = [
    {
      code: '01. Drop-Off',
      text: 'Pick garments, attach condition notes, log advance or UPI, and issue a digital slip.',
    },
    {
      code: '02. Rack Tagging',
      text: 'Move garments across wash, dry clean, and press, then assign slot A-04 or B-12.',
    },
    {
      code: '03. Pickup Alert',
      text: 'Send an automatic WhatsApp readiness alert with balance due for fast handover.',
    },
  ];

  const faqs = [
    {
      q: 'Can we change plans or add WhatsApp messages mid-month?',
      a: 'Yes. Base plans upgrade cleanly and top-up packs (300, 650, or 1,050 messages) can be added anytime.',
    },
    {
      q: 'Do we need special POS hardware to start?',
      a: 'No. VastraDesk runs on any modern browser or tablet; thermal printers and UPI QR displays are optional.',
    },
  ];

  return (
    <section
      id="pricing"
      className="scroll-mt-20 py-16 sm:py-24 bg-[var(--vd-surface-alt)] border-t border-neutral-200"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-10 sm:space-y-12">
        <div className="max-w-2xl space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--vd-accent)]">
            Pricing &amp; Workflow
          </p>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-neutral-950 tracking-tight">
            Simple, transparent counter plans.
          </h2>
          <p className="text-sm text-neutral-600">
            VastraDesk provides B2B store management software. Garment and pressing prices are set
            directly by each store.
          </p>
        </div>

        <div id="workflow" className="scroll-mt-24 grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
          {workflowSteps.map((step) => (
            <div
              key={step.code}
              className="rounded-2xl bg-white border border-neutral-200 p-5 space-y-1.5"
            >
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--vd-accent)]">
                {step.code}
              </p>
              <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed">{step.text}</p>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
          {plans.map((p) => {
            const tv = getPlanTierVisual(p.tier);
            return (
              <div
                key={p.name}
                className={`rounded-3xl border p-6 sm:p-7 flex flex-col justify-between gap-7 transition ${
                  p.featured ? tv.cardSelectedClass : tv.cardClass
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-lg font-extrabold text-neutral-950 flex items-center gap-2">
                      <span className="text-xl leading-none" aria-hidden="true">
                        {tv.emoji}
                      </span>
                      <span>{p.name}</span>
                    </h3>
                    <span
                      className={`px-3 py-1 rounded-full text-[11px] font-bold shrink-0 ${tv.badgeClass}`}
                    >
                      {p.badge}
                    </span>
                  </div>

                  <div className="tabular-nums">
                    <span className={`text-3xl font-extrabold ${tv.priceClass}`}>
                      {p.price}
                    </span>
                    <span className="text-xs text-neutral-600"> / month (excl. taxes)</span>
                  </div>

                  <p className="text-xs text-neutral-700 leading-relaxed">{p.desc}</p>

                  <ul className="space-y-2.5 pt-3 border-t border-black/10 text-xs text-neutral-800">
                    {p.bullets.map((b) => (
                      <li key={b} className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectPlan(p.label)}
                  className={`w-full py-3 rounded-full text-xs font-bold transition ${tv.buttonClass}`}
                >
                  Select {p.name}
                </button>
              </div>
            );
          })}
        </div>

        <div className="rounded-2xl bg-white border border-neutral-200 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <p className="font-medium text-neutral-700">
            Need extra WhatsApp notifications? Top-up packs are available anytime for all plans.
          </p>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {WA_ADDON_PACKS_DISPLAY.map((pack) => (
              <span
                key={pack.price}
                className="px-3 py-1 rounded-full bg-neutral-50 border border-neutral-200 font-semibold text-neutral-900 tabular-nums"
              >
                {pack.price} · {pack.messages}
              </span>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
          {faqs.map((item) => (
            <div
              key={item.q}
              className="rounded-2xl bg-white border border-neutral-200 p-5 space-y-1.5"
            >
              <h3 className="text-sm font-bold text-neutral-950">{item.q}</h3>
              <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed">{item.a}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export const ContactAndAboutSection: React.FC<{ preselectedPlan: string }> = ({
  preselectedPlan,
}) => {
  const [storeName, setStoreName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [mobile, setMobile] = useState('');
  const [city, setCity] = useState('');
  const [plan, setPlan] = useState(preselectedPlan);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [referenceId, setReferenceId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setPlan(preselectedPlan);
  }, [preselectedPlan]);

  const buildMailtoHref = () => {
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
    return `${SUPPORT_EMAIL_HREF}?subject=${subject}&body=${body}`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await fetch(ONBOARDING_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storeName: storeName.trim(),
          ownerName: ownerName.trim(),
          mobile: mobile.trim(),
          city: city.trim(),
          plan,
          notes: notes.trim() || undefined,
        }),
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = await res.json().catch(() => ({}));
      setReferenceId(data?.referenceId || `VD-${Date.now().toString().slice(-6)}`);
    } catch {
      setErrorMsg(
        'Your inquiry was not saved because the onboarding API could not be reached. Use the email fallback below to send it directly.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      id="contact"
      className="scroll-mt-20 py-16 sm:py-24 bg-white border-t border-neutral-200"
    >
      <div
        id="about"
        className="scroll-mt-24 max-w-6xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start"
      >
        <div className="lg:col-span-5 space-y-5">
          <div className="space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--vd-accent)]">
              About &amp; Contact
            </p>
            <h2 className="text-3xl font-extrabold text-neutral-950 tracking-tight">
              Built by Kushvi Technologies.
            </h2>
            <p className="text-sm text-neutral-600 leading-relaxed">
              VastraDesk is operated by Kushvi Technologies in Hyderabad, Telangana. Contact us for
              store onboarding, rate-card setup, or support.
            </p>
          </div>

          <div className="space-y-3">
            <div className="bg-white border border-neutral-200 rounded-2xl p-4 flex items-start gap-3.5">
              <div className="w-9 h-9 rounded-xl bg-neutral-100 text-[var(--vd-accent)] flex items-center justify-center shrink-0">
                <Mail className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-neutral-950">Email Support</p>
                <a
                  href={SUPPORT_EMAIL_HREF}
                  className="text-xs font-semibold text-[var(--vd-accent)] underline break-all"
                >
                  {SUPPORT_EMAIL_LABEL}
                </a>
                <p className="text-[11px] text-neutral-500 mt-0.5">
                  Monday – Saturday, 10:00 AM – 6:30 PM IST
                </p>
              </div>
            </div>

            <div className="bg-white border border-neutral-200 rounded-2xl p-4 flex items-start gap-3.5">
              <div className="w-9 h-9 rounded-xl bg-neutral-100 text-[var(--vd-accent)] flex items-center justify-center shrink-0">
                <MapPin className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-bold text-neutral-950">Registered Office</p>
                <p className="text-xs text-neutral-600 leading-relaxed mt-0.5">
                  4-8/272, Bhadramma Nilayam, Bachupally Mandal, Medchal Malkajgiri District,
                  Hyderabad, Telangana - 500090
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-neutral-200 rounded-3xl p-5 sm:p-8">
          <div className="space-y-1 mb-5">
            <h3 className="text-lg font-extrabold text-neutral-950">
              Request Store Demo &amp; Onboarding
            </h3>
            <p className="text-xs text-neutral-500">
              Share your store details to set up your catalog and counter login.
            </p>
          </div>

          {referenceId ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 space-y-3">
              <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm">
                <Check className="w-4 h-4" />
                <span>Onboarding inquiry received (Ref: {referenceId})</span>
              </div>
              <p className="text-xs text-emerald-900 leading-relaxed">
                Our team will reach out to <strong>{mobile}</strong> regarding{' '}
                <strong>{storeName}</strong> on the <strong>{plan}</strong> plan.
              </p>
              <button
                type="button"
                onClick={() => {
                  setReferenceId(null);
                  setStoreName('');
                  setOwnerName('');
                  setMobile('');
                  setCity('');
                  setNotes('');
                }}
                className="px-4 py-2 rounded-full bg-white border border-emerald-300 text-emerald-900 text-xs font-semibold"
              >
                Submit Another Inquiry
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Laundry / Store Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={storeName}
                    onChange={(e) => setStoreName(e.target.value)}
                    placeholder="e.g., Sparkle Dry Cleaners"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 bg-white text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Owner / Manager Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 bg-white text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Mobile / WhatsApp *
                  </label>
                  <input
                    type="tel"
                    required
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder="10-digit number"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 bg-white text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    City / Area *
                  </label>
                  <input
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g., Hyderabad"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 bg-white text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Preferred Plan
                  </label>
                  <select
                    value={plan}
                    onChange={(e) => setPlan(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 bg-white text-sm font-medium text-neutral-900"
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
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Number of Counters or Requirements (Optional)
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Daily order volume, number of counters, or catalog notes..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 bg-white text-sm"
                />
              </div>

              {errorMsg && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
                  <span>{errorMsg}</span>
                  <a href={buildMailtoHref()} className="font-bold underline text-[var(--vd-accent)]">
                    Open Email Client
                  </a>
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <span className="text-xs text-neutral-500">
                  All required fields are marked with *
                </span>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-3 rounded-full bg-[var(--vd-accent)] hover:bg-[var(--vd-accent-hover)] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition"
                >
                  <Send className="w-4 h-4" />
                  <span>{submitting ? 'Submitting...' : 'Send Onboarding Request'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </section>
  );
};
