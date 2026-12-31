import React from 'react';
import { VastraDeskWordmark } from '../../components/VastraDeskWordmark';
import {
  FOOTER_PLATFORM_LINKS,
  LEGAL_LINKS,
  SUPPORT_EMAIL_HREF,
  SUPPORT_EMAIL_LABEL,
  type SectionId,
} from './types';

export const PrivacyPolicySection: React.FC = () => (
  <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
    <div className="space-y-1.5">
      <p className="text-xs font-bold uppercase tracking-wider text-[var(--vd-accent)]">
        Legal &amp; Compliance
      </p>
      <h1 className="text-3xl font-extrabold text-neutral-950 tracking-tight">
        Privacy Policy
      </h1>
      <p className="text-xs text-neutral-500">
        Effective Date: December 2026 · Operated by Kushvi Technologies
      </p>
    </div>

    <div className="bg-white border border-neutral-200 rounded-3xl p-6 sm:p-8 space-y-5 text-xs sm:text-sm text-neutral-600 leading-relaxed">
      <p>
        <strong>Kushvi Technologies</strong> (&ldquo;we&rdquo;, &ldquo;our&rdquo;, or
        &ldquo;us&rdquo;) operates <strong>VastraDesk</strong> (
        <code>https://www.vastradesk.co.in/</code>). This Privacy Policy explains how we
        collect, use, store, and protect information processed through our website and
        store management platform.
      </p>

      <div className="space-y-1.5">
        <h2 className="text-base font-bold text-neutral-950">1. Information We Collect</h2>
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
        <h2 className="text-base font-bold text-neutral-950">2. How We Use Information</h2>
        <ul className="list-disc pl-5 space-y-1">
          <li>
            Provide counter billing, catalog rate management, rack tracking, and digital receipts.
          </li>
          <li>
            Send transactional WhatsApp notifications (order receipt, rack-ready pickup
            alert, and delivery confirmation) initiated by active store orders.
          </li>
          <li>Maintain security, prevent unauthorized access, and provide customer support.</li>
        </ul>
      </div>

      <div className="space-y-1.5">
        <h2 className="text-base font-bold text-neutral-950">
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
            className="text-[var(--vd-accent)] font-semibold underline"
          >
            {SUPPORT_EMAIL_LABEL}
          </a>
          .
        </p>
      </div>

      <div className="space-y-1.5">
        <h2 className="text-base font-bold text-neutral-950">
          4. Data Retention, Security &amp; Contact
        </h2>
        <p>
          We use encrypted HTTPS transport, role-based access controls, and vetted cloud
          hosting/messaging infrastructure to safeguard data. For data access, correction,
          or deletion inquiries, contact <strong>Kushvi Technologies</strong> at{' '}
          <a
            href={SUPPORT_EMAIL_HREF}
            className="text-[var(--vd-accent)] font-semibold underline"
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

export const TermsSection: React.FC = () => (
  <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
    <div className="space-y-1.5">
      <p className="text-xs font-bold uppercase tracking-wider text-[var(--vd-accent)]">
        Legal &amp; Compliance
      </p>
      <h1 className="text-3xl font-extrabold text-neutral-950 tracking-tight">
        Terms &amp; Conditions
      </h1>
      <p className="text-xs text-neutral-500">
        Effective Date: December 2026 · Kushvi Technologies
      </p>
    </div>

    <div className="bg-white border border-neutral-200 rounded-3xl p-6 sm:p-8 space-y-5 text-xs sm:text-sm text-neutral-600 leading-relaxed">
      <p>
        These Terms &amp; Conditions govern access to and use of <strong>VastraDesk</strong> (
        <code>https://www.vastradesk.co.in/</code>), operated by{' '}
        <strong>Kushvi Technologies</strong>.
      </p>

      <div className="space-y-1.5">
        <h2 className="text-base font-bold text-neutral-950">1. Platform Scope</h2>
        <p>
          VastraDesk provides software tools for laundry and dry-cleaning stores to manage
          billing, pricing, rack locations, digital receipts, and order notifications.
          Kushvi Technologies does not perform physical garment cleaning, pressing, or
          doorstep pickup/delivery and is not a party to the service contract between a
          merchant store and its retail customer.
        </p>
      </div>

      <div className="space-y-1.5">
        <h2 className="text-base font-bold text-neutral-950">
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
        <h2 className="text-base font-bold text-neutral-950">
          3. Subscription &amp; Service Availability
        </h2>
        <p>
          Store accounts are subject to their selected plan limits and monthly WhatsApp
          notification quotas. Kushvi Technologies reserves the right to suspend accounts
          that breach acceptable-use or messaging compliance standards.
        </p>
      </div>

      <div className="space-y-1.5">
        <h2 className="text-base font-bold text-neutral-950">4. Contact Information</h2>
        <p>
          For questions regarding these terms, contact{' '}
          <a
            href={SUPPORT_EMAIL_HREF}
            className="text-[var(--vd-accent)] font-semibold underline"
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

export const RefundPolicySection: React.FC = () => (
  <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
    <div className="space-y-1.5">
      <p className="text-xs font-bold uppercase tracking-wider text-[var(--vd-accent)]">
        Legal &amp; Compliance
      </p>
      <h1 className="text-3xl font-extrabold text-neutral-950 tracking-tight">
        Refund &amp; Cancellation Policy
      </h1>
      <p className="text-xs text-neutral-500">
        Effective Date: December 2026 · Kushvi Technologies
      </p>
    </div>

    <div className="bg-white border border-neutral-200 rounded-3xl p-6 sm:p-8 space-y-5 text-xs sm:text-sm text-neutral-600 leading-relaxed">
      <div className="space-y-1.5">
        <h2 className="text-base font-bold text-neutral-950">
          1. Merchant Software Subscription Cancellation
        </h2>
        <p>
          Store owners subscribing to VastraDesk may cancel future subscription renewals at
          any time before the next billing cycle by emailing{' '}
          <a
            href={SUPPORT_EMAIL_HREF}
            className="text-[var(--vd-accent)] font-semibold underline"
          >
            {SUPPORT_EMAIL_LABEL}
          </a>
          . Upon cancellation, no subsequent renewal charges will be billed, and store
          access remains active through the end of the current paid period.
        </p>
      </div>

      <div className="space-y-1.5">
        <h2 className="text-base font-bold text-neutral-950">2. Subscription Refunds</h2>
        <p>
          Software subscription fees already paid for an active billing period are
          generally non-refundable once platform access or WhatsApp messaging quota has
          been provisioned, except in cases of verified duplicate billing, technical
          overcharge, or where required by applicable Indian law. Approved refunds are
          processed back to the original payment method within 5–7 business days.
        </p>
      </div>

      <div className="space-y-1.5">
        <h2 className="text-base font-bold text-neutral-950">
          3. Retail Garment Order Refunds &amp; Adjustments
        </h2>
        <p>
          Payments, advances, express charges, and refunds for physical laundry or
          dry-cleaning orders are handled directly by the participating store that issued
          the order receipt. Customers may contact the store listed on their receipt or
          email{' '}
          <a
            href={SUPPORT_EMAIL_HREF}
            className="text-[var(--vd-accent)] font-semibold underline"
          >
            {SUPPORT_EMAIL_LABEL}
          </a>{' '}
          for assistance reaching the store.
        </p>
      </div>
    </div>
  </div>
);

export const PublicFooter: React.FC<{
  onScrollTo: (e: React.MouseEvent, id: SectionId) => void;
  onGoRoute: (e: React.MouseEvent, target: string) => void;
}> = ({ onScrollTo, onGoRoute }) => (
  <footer className="bg-[var(--vd-footer-bg)] border-t border-neutral-800 text-neutral-300">
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-12 gap-8 text-xs">
      <div className="md:col-span-6 space-y-2">
        <div className="flex items-center gap-2.5">
          <img
            src="/favicon.svg"
            alt="VastraDesk"
            className="w-7 h-7 object-contain shrink-0 select-none"
          />
          <p className="text-sm font-extrabold text-white">
            <VastraDeskWordmark onDark />
          </p>
        </div>
        <p className="leading-relaxed max-w-md text-neutral-400">
          Kushvi Technologies · Hyderabad, Telangana, India. Registered office: 4-8/272, Bhadramma
          Nilayam, Bachupally Mandal, Medchal Malkajgiri District, Hyderabad - 500090.
        </p>
        <p>
          <a
            href={SUPPORT_EMAIL_HREF}
            className="text-[var(--vd-accent-on-dark)] underline font-semibold"
          >
            {SUPPORT_EMAIL_LABEL}
          </a>
        </p>
      </div>

      <div className="md:col-span-3 space-y-2">
        <p className="font-bold uppercase tracking-wider text-white">Platform</p>
        <ul className="space-y-1.5">
          {FOOTER_PLATFORM_LINKS.map((item) => (
            <li key={item.id}>
              <a
                href={`#${item.id}`}
                onClick={(e) => onScrollTo(e, item.id)}
                className="text-neutral-400 hover:text-white transition"
              >
                {item.label}
              </a>
            </li>
          ))}
          <li>
            <a
              href="/pickup"
              onClick={(e) => onGoRoute(e, '/pickup')}
              className="text-[var(--vd-accent-on-dark)] hover:text-white font-semibold transition"
            >
              Book Doorstep Pickup
            </a>
          </li>
        </ul>
      </div>

      <div className="md:col-span-3 space-y-2">
        <p className="font-bold uppercase tracking-wider text-white">Legal</p>
        <ul className="space-y-1.5">
          {LEGAL_LINKS.map((item) => (
            <li key={item.path}>
              <a
                href={item.path}
                onClick={(e) => onGoRoute(e, item.path)}
                className="text-neutral-400 hover:text-white transition"
              >
                {item.label}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </div>

    <div className="border-t border-neutral-800 py-4 px-4 sm:px-6 text-[11px] text-neutral-500">
      <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
        <p>© {new Date().getFullYear()} Kushvi Technologies. All rights reserved.</p>
        <p>vastradesk.co.in</p>
      </div>
    </div>
  </footer>
);