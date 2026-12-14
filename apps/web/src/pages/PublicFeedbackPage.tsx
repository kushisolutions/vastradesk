import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  AlertCircle,
  Star,
  Sparkles,
  ReceiptText,
  Phone,
  Shirt,
} from 'lucide-react';
import { apiFetch } from '../lib/apiClient';
import { VastraDeskWordmark } from '../components/VastraDeskWordmark';

interface PublicFeedbackPageProps {
  token?: string;
  onNavigate?: (path: string) => void;
}

interface RatingMetric {
  key:
    | 'overallRating'
    | 'serviceQuality'
    | 'deliveryExperience'
    | 'staffBehaviour'
    | 'cleanlinessFinishing';
  label: string;
  hint: string;
}

const RATING_METRICS: RatingMetric[] = [
  {
    key: 'overallRating',
    label: 'Overall Rating',
    hint: 'Your overall experience with our laundry service',
  },
  {
    key: 'serviceQuality',
    label: 'Service Quality',
    hint: 'Washing, dry cleaning, and fabric care quality',
  },
  {
    key: 'cleanlinessFinishing',
    label: 'Cleanliness and Finishing',
    hint: 'Stain removal, freshness, ironing, and folding',
  },
  {
    key: 'deliveryExperience',
    label: 'Delivery Experience',
    hint: 'On-time readiness, pickup, and packaging care',
  },
  {
    key: 'staffBehaviour',
    label: 'Staff Behaviour',
    hint: 'Politeness, helpfulness, and communication',
  },
];

const RATING_LABELS: Record<number, string> = {
  1: 'Poor',
  2: 'Fair',
  3: 'Good',
  4: 'Very Good',
  5: 'Excellent',
};

const CONFIRMATION_MESSAGE =
  'Thank you for your valuable feedback! Your response helps us improve our laundry service.';

function StarSelector({
  value,
  onChange,
  label,
  hint,
}: {
  value: number;
  onChange: (next: number) => void;
  label: string;
  hint: string;
}) {
  const [hovered, setHovered] = useState<number>(0);
  const displayValue = hovered || value;

  return (
    <div className="rounded-2xl border border-slate-200/90 bg-white p-4 transition hover:border-indigo-200/80">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
        <div className="min-w-0">
          <p className="text-sm font-bold text-slate-900">{label}</p>
          <p className="text-xs text-slate-500 mt-0.5">{hint}</p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div
            className="flex items-center gap-1"
            role="radiogroup"
            aria-label={label}
            onMouseLeave={() => setHovered(0)}
          >
            {[1, 2, 3, 4, 5].map((star) => {
              const active = star <= displayValue;
              return (
                <button
                  key={star}
                  type="button"
                  role="radio"
                  aria-checked={value === star}
                  aria-label={`${star} star${star > 1 ? 's' : ''}`}
                  onMouseEnter={() => setHovered(star)}
                  onClick={() => onChange(star)}
                  className="p-1.5 rounded-xl transition transform active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  <Star
                    className={`w-7 h-7 sm:w-6 sm:h-6 transition-colors ${
                      active
                        ? 'fill-amber-400 text-amber-400 drop-shadow-xs'
                        : 'fill-slate-100 text-slate-300 hover:text-amber-300'
                    }`}
                  />
                </button>
              );
            })}
          </div>
          <span
            className={`min-w-[66px] text-right text-xs font-bold ${
              value > 0 ? 'text-amber-600' : 'text-slate-400'
            }`}
          >
            {displayValue > 0 ? RATING_LABELS[displayValue] : 'Select'}
          </span>
        </div>
      </div>
    </div>
  );
}

export const PublicFeedbackPage: React.FC<PublicFeedbackPageProps> = ({
  token,
  onNavigate,
}) => {
  const resolvedToken =
    token || window.location.pathname.replace(/^\/feedback\//, '').split('/')[0];

  const [context, setContext] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [ratings, setRatings] = useState<Record<RatingMetric['key'], number>>({
    overallRating: 0,
    serviceQuality: 0,
    deliveryExperience: 0,
    staffBehaviour: 0,
    cleanlinessFinishing: 0,
  });
  const [customerName, setCustomerName] = useState('');
  const [writtenFeedback, setWrittenFeedback] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!resolvedToken) {
      setLoadError('Invalid feedback link.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError(null);
    apiFetch(`/api/v1/public/feedback/${encodeURIComponent(resolvedToken)}`)
      .then((res) => {
        setContext(res);
        setCustomerName(String(res?.customerName || ''));
        if (res?.alreadySubmitted) {
          setSubmittedMessage(CONFIRMATION_MESSAGE);
        }
      })
      .catch((err: any) => {
        setLoadError(err?.message || 'Unable to load customer feedback form.');
      })
      .finally(() => setLoading(false));
  }, [resolvedToken]);

  const allRatingsSelected = RATING_METRICS.every((m) => ratings[m.key] >= 1 && ratings[m.key] <= 5);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!allRatingsSelected) {
      setSubmitError('Please select a 1–5 star rating for all five categories.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch(`/api/v1/public/feedback/${encodeURIComponent(resolvedToken)}`, {
        method: 'POST',
        body: JSON.stringify({
          customerName: customerName.trim() || context?.customerName || 'Customer',
          overallRating: ratings.overallRating,
          serviceQuality: ratings.serviceQuality,
          deliveryExperience: ratings.deliveryExperience,
          staffBehaviour: ratings.staffBehaviour,
          cleanlinessFinishing: ratings.cleanlinessFinishing,
          comments: writtenFeedback.trim() || undefined,
        }),
      });
      setSubmittedMessage(res?.message || CONFIRMATION_MESSAGE);
      setContext((prev: any) => ({
        ...(prev || {}),
        alreadySubmitted: true,
        existingFeedback: {
          overallRating: ratings.overallRating,
          serviceQuality: ratings.serviceQuality,
          deliveryExperience: ratings.deliveryExperience,
          staffBehaviour: ratings.staffBehaviour,
          cleanlinessFinishing: ratings.cleanlinessFinishing,
          comments: writtenFeedback.trim() || null,
        },
      }));
    } catch (err: any) {
      setSubmitError(err?.message || 'Failed to submit your feedback. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#EEF2FF]/60 via-[#F8FAFC] to-slate-100 text-slate-900 py-6 px-3 sm:px-6">
      <div className="max-w-xl mx-auto space-y-4">
        {/* Header Brand Card */}
        <div className="rounded-3xl bg-white border border-slate-200/80 shadow-sm p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-[#4F46E5] text-white flex items-center justify-center shadow-sm shrink-0">
                <Shirt className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#4F46E5]">
                  Customer Feedback
                </p>
                <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 truncate">
                  {context?.shopName || 'Laundry Store'}
                </h1>
              </div>
            </div>

            {context?.orderNumber && (
              <span className="px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-extrabold text-slate-800 tabular-nums shrink-0">
                {context.orderNumber}
              </span>
            )}
          </div>

          {context?.shopAddress || context?.shopPhone ? (
            <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              {context?.shopAddress && <span className="truncate">{context.shopAddress}</span>}
              {context?.shopPhone && (
                <a
                  href={`tel:${context.shopPhone}`}
                  className="inline-flex items-center gap-1 font-semibold text-[#4F46E5] hover:underline shrink-0"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>{context.shopPhone}</span>
                </a>
              )}
            </div>
          ) : null}
        </div>

        {/* Body */}
        {loading ? (
          <div className="rounded-3xl bg-white border border-slate-200/80 p-10 flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-7 h-7 animate-spin text-[#4F46E5]" />
            <p className="text-sm font-semibold text-slate-500">Loading feedback form...</p>
          </div>
        ) : loadError ? (
          <div className="rounded-3xl bg-white border border-rose-200 p-6 sm:p-8 text-center space-y-3 shadow-xs">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6" />
            </div>
            <h2 className="text-base font-extrabold text-slate-900">Feedback Unavailable</h2>
            <p className="text-sm text-slate-600 leading-relaxed">{loadError}</p>
          </div>
        ) : submittedMessage ? (
          <div className="rounded-3xl bg-white border border-emerald-200 p-6 sm:p-8 text-center space-y-4 shadow-sm">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-extrabold text-slate-900">Feedback Received</h2>
              <p className="text-sm font-medium text-slate-700 leading-relaxed">
                {submittedMessage}
              </p>
            </div>

            {context?.existingFeedback && (
              <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 text-left space-y-2 text-xs">
                <div className="flex items-center justify-between font-bold text-slate-800">
                  <span>Overall Rating</span>
                  <span className="inline-flex items-center gap-1 text-amber-600">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                    {context.existingFeedback.overallRating} / 5
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-slate-600">
                  <span>Service Quality: {context.existingFeedback.serviceQuality}/5</span>
                  <span>Cleanliness: {context.existingFeedback.cleanlinessFinishing}/5</span>
                  <span>Delivery: {context.existingFeedback.deliveryExperience}/5</span>
                  <span>Staff Behaviour: {context.existingFeedback.staffBehaviour}/5</span>
                </div>
                {(context.existingFeedback.comments || context.existingFeedback.writtenFeedback) && (
                  <p className="pt-1.5 border-t border-slate-200 text-slate-700 italic">
                    “{context.existingFeedback.comments || context.existingFeedback.writtenFeedback}”
                  </p>
                )}
              </div>
            )}

            {context?.orderPublicToken && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => {
                    const url = `/track/${context.orderPublicToken}`;
                    if (onNavigate) onNavigate(url);
                    else window.location.href = url;
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition"
                >
                  <ReceiptText className="w-4 h-4" />
                  <span>View Order Receipt</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="rounded-3xl bg-white border border-slate-200/80 shadow-sm p-5 sm:p-6 space-y-3">
              <div className="flex items-center justify-between gap-2 pb-1">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-[#4F46E5]" />
                    <span>Rate Your Laundry Experience</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Order {context?.orderNumber} · {context?.totalPieces ?? context?.totalItems ?? 0} garment
                    {(context?.totalPieces ?? context?.totalItems ?? 0) === 1 ? '' : 's'}
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                {RATING_METRICS.map((metric) => (
                  <StarSelector
                    key={metric.key}
                    label={metric.label}
                    hint={metric.hint}
                    value={ratings[metric.key]}
                    onChange={(next) =>
                      setRatings((prev) => ({
                        ...prev,
                        [metric.key]: next,
                      }))
                    }
                  />
                ))}
              </div>

              <div className="pt-2 grid grid-cols-1 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Your Name
                  </label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Customer Name"
                    maxLength={80}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Written Feedback <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <textarea
                    rows={3}
                    value={writtenFeedback}
                    onChange={(e) => setWrittenFeedback(e.target.value)}
                    maxLength={1200}
                    placeholder="Share anything you loved or any suggestions to help us serve you better..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 resize-none"
                  />
                </div>
              </div>

              {submitError && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-semibold text-rose-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{submitError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3.5 px-5 rounded-2xl bg-[#4F46E5] hover:bg-[#4338CA] disabled:opacity-60 text-white text-sm font-extrabold shadow-sm transition flex items-center justify-center gap-2"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Submitting Feedback...</span>
                  </>
                ) : (
                  <>
                    <Star className="w-4 h-4 fill-white" />
                    <span>Submit Feedback</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}

        <div className="text-center pt-1 pb-4 text-[11px] text-slate-400">
          Powered by <VastraDeskWordmark />
        </div>
      </div>
    </div>
  );
};
