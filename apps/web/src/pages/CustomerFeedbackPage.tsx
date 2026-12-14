import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Star,
  Download,
  Search,
  Loader2,
  AlertCircle,
  Calendar,
  TrendingUp,
  MessageSquareText,
  Award,
  X,
  ExternalLink,
  Crown,
  Sparkles,
  RefreshCw,
} from 'lucide-react';
import { API_BASE_URL, apiFetch } from '../lib/apiClient';
import { toast } from '../components/Toast';

type FeedbackPeriod = 'today' | '7d' | '30d' | 'all' | 'custom';

interface FeedbackItem {
  id: string;
  orderId: string;
  orderNumber: string;
  customerName: string;
  customerPhone?: string;
  overallRating: number;
  serviceQuality: number;
  deliveryExperience: number;
  staffBehaviour: number;
  cleanlinessFinishing: number;
  comments?: string | null;
  submittedAt: string;
  orderTotalAmount?: number;
  orderPaymentStatus?: string;
  orderDeliveredAt?: string | null;
  itemsSummary?: string;
}

interface FeedbackSummaryResponse {
  totalFeedback: number;
  averageRating: number;
  categoryAverages: {
    serviceQuality: number;
    deliveryExperience: number;
    staffBehaviour: number;
    cleanlinessFinishing: number;
  };
  starCounts: {
    5: number;
    4: number;
    3: number;
    2: number;
    1: number;
  };
  trends: Array<{ date: string; count: number; avgRating: number }>;
  items: FeedbackItem[];
}

interface CustomerFeedbackPageProps {
  tenant?: any;
  isProActive: boolean;
  onOpenBilling?: () => void;
  onNavigate?: (path: string) => void;
}

function formatDateTimeIst(iso?: string | null): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatShortDay(dateKey: string): string {
  const dt = new Date(`${dateKey}T12:00:00+05:30`);
  if (Number.isNaN(dt.getTime())) return dateKey;
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
  });
}

function renderStarsRow(count: number, sizeClass = 'w-3.5 h-3.5') {
  return (
    <span className="inline-flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={`${sizeClass} ${
            n <= Math.round(count)
              ? 'fill-amber-400 text-amber-400'
              : 'fill-slate-100 text-slate-200'
          }`}
        />
      ))}
    </span>
  );
}

export const CustomerFeedbackPage: React.FC<CustomerFeedbackPageProps> = ({
  isProActive,
  onOpenBilling,
  onNavigate,
}) => {
  const [period, setPeriod] = useState<FeedbackPeriod>('30d');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [ratingFilter, setRatingFilter] = useState<string>('');
  const [orderIdFilter, setOrderIdFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [data, setData] = useState<FeedbackSummaryResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [upgradeRequired, setUpgradeRequired] = useState(false);

  const [selectedFeedbackId, setSelectedFeedbackId] = useState<string | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailData, setDetailData] = useState<any | null>(null);
  const [exportingCsv, setExportingCsv] = useState(false);

  const queryParamsString = useMemo(() => {
    const params = new URLSearchParams();
    params.set('range', period);
    if (period === 'custom') {
      if (customFrom) params.set('from', customFrom);
      if (customTo) params.set('to', customTo);
    }
    if (ratingFilter) params.set('rating', ratingFilter);
    if (orderIdFilter.trim()) params.set('orderId', orderIdFilter.trim());
    if (searchQuery.trim()) params.set('search', searchQuery.trim());
    return params.toString();
  }, [period, customFrom, customTo, ratingFilter, orderIdFilter, searchQuery]);

  const loadSummary = useCallback(async () => {
    if (!isProActive) {
      setUpgradeRequired(true);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    setUpgradeRequired(false);
    try {
      const res = await apiFetch(`/api/v1/feedback/summary?${queryParamsString}`);
      setData(res as FeedbackSummaryResponse);
    } catch (err: any) {
      const msg = err?.message || 'Unable to load customer feedback.';
      if (
        Number(err?.status) === 403 ||
        msg.toLowerCase().includes('pro subscription')
      ) {
        setUpgradeRequired(true);
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  }, [isProActive, queryParamsString]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  const openFeedbackDetail = async (id: string) => {
    setSelectedFeedbackId(id);
    setDetailData(null);
    setDetailLoading(true);
    try {
      const detail = await apiFetch(`/api/v1/feedback/${encodeURIComponent(id)}`);
      setDetailData(detail);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load order details.');
      setSelectedFeedbackId(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleExportCsv = async () => {
    if (!isProActive || exportingCsv) return;
    setExportingCsv(true);
    try {
      const url = `${API_BASE_URL}/api/v1/feedback/export/csv?${queryParamsString}`;
      const resp = await fetch(url, { credentials: 'include' });
      if (!resp.ok) {
        const body = await resp.json().catch(() => ({}));
        throw new Error(body?.message || 'Export failed.');
      }
      const blob = await resp.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = `vastradesk-customer-feedback-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objUrl);
      toast.success('Feedback CSV downloaded.');
    } catch (err: any) {
      toast.error(err?.message || 'Could not export CSV.');
    } finally {
      setExportingCsv(false);
    }
  };

  if (!isProActive || upgradeRequired) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10">
        <div className="rounded-3xl bg-white border border-amber-200/90 shadow-sm p-6 sm:p-8 space-y-5">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center shrink-0">
              <Crown className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-extrabold uppercase tracking-wider">
                <Sparkles className="w-3 h-3" />
                <span>Pro Feature</span>
              </div>
              <h1 className="text-xl font-extrabold text-slate-900">
                Upgrade to Pro to Unlock Customer Feedback
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                Automated post-delivery WhatsApp feedback invitations, verified 5-category customer
                ratings, trend analytics, and CSV exports are exclusively available on an active{' '}
                <span className="font-bold text-slate-900">VastraDesk Pro</span> subscription.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5">
              <p className="font-bold text-slate-900">Auto Feedback Links</p>
              <p className="text-slate-600 mt-1">
                Sent automatically inside Pro Delivered WhatsApp alerts.
              </p>
            </div>
            <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5">
              <p className="font-bold text-slate-900">5-Dimension Ratings</p>
              <p className="text-slate-600 mt-1">
                Track Service Quality, Delivery, Staff Behaviour & Cleanliness.
              </p>
            </div>
            <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5">
              <p className="font-bold text-slate-900">Trends & CSV Export</p>
              <p className="text-slate-600 mt-1">
                Monitor rating trends over time and export full review history.
              </p>
            </div>
          </div>

          {onOpenBilling && (
            <div className="pt-1 flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                onClick={onOpenBilling}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold shadow-xs transition"
              >
                <Crown className="w-4 h-4" />
                <span>Upgrade to Pro Plan</span>
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  const totalFeedback = data?.totalFeedback ?? 0;
  const averageRating = data?.averageRating ?? 0;
  const starCounts = data?.starCounts || { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  const categoryAverages = data?.categoryAverages || {
    serviceQuality: 0,
    deliveryExperience: 0,
    staffBehaviour: 0,
    cleanlinessFinishing: 0,
  };
  const distribution = ([5, 4, 3, 2, 1] as const).map((rating) => {
    const count = Number(starCounts[rating] || 0);
    const percentage = totalFeedback > 0 ? Math.round((count / totalFeedback) * 100) : 0;
    return { rating, count, percentage };
  });
  const trends = data?.trends || [];
  const recentFeedback = data?.items || [];
  const maxTrendCount = Math.max(1, ...trends.map((t) => t.count));

  return (
    <div className="max-w-[1440px] mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-5">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 flex items-center gap-2">
              <Star className="w-6 h-6 fill-amber-400 text-amber-400" />
              <span>Customer Feedback</span>
            </h1>
            <span className="px-2.5 py-0.5 rounded-full bg-amber-100 border border-amber-200 text-amber-800 text-[11px] font-extrabold">
              PRO
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Verified post-delivery customer ratings, quality metrics, and review insights.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadSummary()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={exportingCsv || loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] disabled:opacity-60 text-white text-xs font-bold shadow-xs transition"
          >
            {exportingCsv ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="rounded-2xl bg-white border border-slate-200/80 p-3.5 sm:p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'today', label: 'Today' },
              { id: '7d', label: 'Last 7 Days' },
              { id: '30d', label: 'Last 30 Days' },
              { id: 'all', label: 'All Time' },
              { id: 'custom', label: 'Custom Date Range' },
            ] as Array<{ id: FeedbackPeriod; label: string }>
          ).map((tab) => {
            const active = period === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPeriod(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  active
                    ? 'bg-[#EEF2FF] text-[#4338CA] border border-[#C7D2FE]'
                    : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200/70'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search customer, comment, or phone..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          <input
            type="text"
            value={orderIdFilter}
            onChange={(e) => setOrderIdFilter(e.target.value)}
            placeholder="Filter by Order ID (e.g. ST01-0042)"
            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />

          <select
            value={ratingFilter}
            onChange={(e) => setRatingFilter(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          >
            <option value="">All Star Ratings</option>
            <option value="5">5 Stars Only</option>
            <option value="4">4 Stars Only</option>
            <option value="3">3 Stars Only</option>
            <option value="2">2 Stars Only</option>
            <option value="1">1 Star Only</option>
          </select>

          {period === 'custom' ? (
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                aria-label="From date"
                className="px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-800"
              />
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                aria-label="To date"
                className="px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-800"
              />
            </div>
          ) : (
            <div className="flex items-center justify-end">
              {(ratingFilter || orderIdFilter || searchQuery) && (
                <button
                  type="button"
                  onClick={() => {
                    setRatingFilter('');
                    setOrderIdFilter('');
                    setSearchQuery('');
                  }}
                  className="text-xs font-bold text-indigo-600 hover:underline"
                >
                  Clear Filters
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Loading / Error State */}
      {error && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 p-4 flex items-center justify-between gap-3 text-sm text-rose-700">
          <div className="flex items-center gap-2 font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadSummary()}
            className="px-3 py-1 rounded-lg bg-white border border-rose-200 text-xs font-bold text-rose-700 hover:bg-rose-50"
          >
            Retry
          </button>
        </div>
      )}

      {loading && !data ? (
        <div className="rounded-2xl bg-white border border-slate-200/80 p-12 flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-7 h-7 animate-spin text-[#4F46E5]" />
          <p className="text-xs font-semibold text-slate-500">Loading feedback analytics...</p>
        </div>
      ) : (
        <>
          {/* KPI Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-white border border-slate-200/80 p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Total Feedback</span>
                <MessageSquareText className="w-4 h-4 text-[#4F46E5]" />
              </div>
              <p className="text-2xl font-extrabold text-slate-900 mt-1.5 tabular-nums">
                {totalFeedback}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">Verified delivered orders</p>
            </div>

            <div className="rounded-2xl bg-white border border-slate-200/80 p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Average Rating</span>
                <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
              </div>
              <div className="flex items-baseline gap-2 mt-1.5">
                <p className="text-2xl font-extrabold text-slate-900 tabular-nums">
                  {averageRating.toFixed(2)}
                </p>
                <span className="text-xs font-bold text-slate-400">/ 5.0</span>
              </div>
              <div className="mt-1">{renderStarsRow(averageRating, 'w-3.5 h-3.5')}</div>
            </div>

            <div className="rounded-2xl bg-white border border-slate-200/80 p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>5-Star Reviews</span>
                <Award className="w-4 h-4 text-emerald-600" />
              </div>
              <p className="text-2xl font-extrabold text-emerald-700 mt-1.5 tabular-nums">
                {starCounts[5]}
              </p>
              <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                4★: {starCounts[4]} · 3★: {starCounts[3]}
              </p>
            </div>

            <div className="rounded-2xl bg-white border border-slate-200/80 p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Quality Breakdown</span>
                <TrendingUp className="w-4 h-4 text-indigo-600" />
              </div>
              <div className="mt-2 grid grid-cols-2 gap-x-2 gap-y-1 text-[11px] text-slate-700 tabular-nums">
                <span>Service: {categoryAverages.serviceQuality.toFixed(1)}★</span>
                <span>Delivery: {categoryAverages.deliveryExperience.toFixed(1)}★</span>
                <span>Staff: {categoryAverages.staffBehaviour.toFixed(1)}★</span>
                <span>Clean: {categoryAverages.cleanlinessFinishing.toFixed(1)}★</span>
              </div>
            </div>
          </div>

          {/* Star Count Strip (5 down to 1 explicit counts) */}
          <div className="grid grid-cols-5 gap-2">
            {[
              { stars: 5, count: starCounts[5], tone: 'bg-emerald-50 border-emerald-200 text-emerald-800' },
              { stars: 4, count: starCounts[4], tone: 'bg-teal-50 border-teal-200 text-teal-800' },
              { stars: 3, count: starCounts[3], tone: 'bg-amber-50 border-amber-200 text-amber-800' },
              { stars: 2, count: starCounts[2], tone: 'bg-orange-50 border-orange-200 text-orange-800' },
              { stars: 1, count: starCounts[1], tone: 'bg-rose-50 border-rose-200 text-rose-800' },
            ].map((item) => (
              <button
                key={item.stars}
                type="button"
                onClick={() =>
                  setRatingFilter((prev) =>
                    prev === String(item.stars) ? '' : String(item.stars),
                  )
                }
                className={`rounded-xl border px-2.5 py-2 text-center transition ${
                  ratingFilter === String(item.stars) ? 'ring-2 ring-indigo-500' : ''
                } ${item.tone}`}
              >
                <p className="text-[11px] font-bold">{item.stars}★ Reviews</p>
                <p className="text-base font-extrabold tabular-nums mt-0.5">{item.count}</p>
              </button>
            ))}
          </div>

          {/* Charts Row: Rating Distribution + Trends Over Time */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Rating Distribution Chart */}
            <div className="rounded-2xl bg-white border border-slate-200/80 p-4 sm:p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-slate-900">Rating Distribution</h2>
                <span className="text-[11px] font-semibold text-slate-400">Click bar to filter</span>
              </div>

              <div className="space-y-2.5">
                {distribution.map((row) => (
                  <button
                    key={row.rating}
                    type="button"
                    onClick={() =>
                      setRatingFilter((prev) =>
                        prev === String(row.rating) ? '' : String(row.rating),
                      )
                    }
                    className="w-full flex items-center gap-3 group text-left"
                  >
                    <span className="w-10 text-xs font-bold text-slate-700 shrink-0 tabular-nums">
                      {row.rating} ★
                    </span>
                    <div className="flex-1 h-3 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          row.rating >= 4
                            ? 'bg-emerald-500'
                            : row.rating === 3
                              ? 'bg-amber-400'
                              : 'bg-rose-500'
                        }`}
                        style={{ width: `${row.percentage}%` }}
                      />
                    </div>
                    <span className="w-20 text-right text-xs font-semibold text-slate-600 tabular-nums shrink-0">
                      {row.count} ({row.percentage}%)
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Feedback Trends Over Time Chart */}
            <div className="rounded-2xl bg-white border border-slate-200/80 p-4 sm:p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-slate-900">
                  Feedback Trends Over Time
                </h2>
                <span className="text-[11px] font-semibold text-slate-400">
                  Daily responses & avg ★
                </span>
              </div>

              {trends.length === 0 ? (
                <div className="h-40 flex items-center justify-center text-xs text-slate-400">
                  No trend data in the selected date range.
                </div>
              ) : (
                <div className="h-44 flex items-end gap-2 pt-4 pb-1 overflow-x-auto">
                  {trends.slice(-14).map((bucket) => {
                    const heightPct = Math.max(12, Math.round((bucket.count / maxTrendCount) * 100));
                    return (
                      <div
                        key={bucket.date}
                        title={`${formatShortDay(bucket.date)}: ${bucket.count} reviews · Avg ${bucket.avgRating}★`}
                        className="flex-1 min-w-[34px] h-full flex flex-col items-center justify-end gap-1.5"
                      >
                        <span className="text-[10px] font-bold text-amber-600 tabular-nums">
                          {bucket.avgRating.toFixed(1)}★
                        </span>
                        <div className="w-full flex-1 flex items-end justify-center">
                          <div
                            className="w-6 sm:w-7 rounded-t-lg bg-[#4F46E5]/90 hover:bg-[#4F46E5] transition-all relative flex items-start justify-center"
                            style={{ height: `${heightPct}%` }}
                          >
                            <span className="text-[9px] font-extrabold text-white pt-1 tabular-nums">
                              {bucket.count}
                            </span>
                          </div>
                        </div>
                        <span className="text-[10px] font-medium text-slate-500 whitespace-nowrap">
                          {formatShortDay(bucket.date)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Recent Customer Reviews List */}
          <div className="rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-slate-900">
                Recent Customer Reviews ({recentFeedback.length})
              </h2>
            </div>

            {recentFeedback.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <MessageSquareText className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-sm font-bold text-slate-700">No feedback reviews yet</p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  When delivered orders receive ratings via your Pro WhatsApp feedback link, they
                  will appear here automatically.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {recentFeedback.map((fb) => (
                  <div
                    key={fb.id}
                    className="p-4 sm:px-5 hover:bg-slate-50/70 transition flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3"
                  >
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-extrabold text-slate-900">
                          {fb.customerName}
                        </span>
                        <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-[11px] font-bold text-slate-700 tabular-nums">
                          {fb.orderNumber}
                        </span>
                        {renderStarsRow(fb.overallRating, 'w-3.5 h-3.5')}
                        <span className="text-xs font-extrabold text-amber-600 tabular-nums">
                          {fb.overallRating}.0
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 tabular-nums">
                        <span>Service: {fb.serviceQuality}/5</span>
                        <span>Cleanliness: {fb.cleanlinessFinishing}/5</span>
                        <span>Delivery: {fb.deliveryExperience}/5</span>
                        <span>Staff: {fb.staffBehaviour}/5</span>
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          {formatDateTimeIst(fb.submittedAt)}
                        </span>
                      </div>

                      {fb.comments ? (
                        <p className="text-xs sm:text-sm text-slate-700 bg-slate-50 border border-slate-200/70 rounded-xl px-3 py-2 mt-1">
                          “{fb.comments}”
                        </p>
                      ) : (
                        <p className="text-[11px] text-slate-400 italic">No written comment left</p>
                      )}
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void openFeedbackDetail(fb.id)}
                        className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-indigo-50 hover:border-indigo-200 text-xs font-bold text-slate-700 hover:text-indigo-700 transition"
                      >
                        View Order Details
                      </button>
                      {fb.orderTotalAmount !== undefined && (
                        <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                          ₹{fb.orderTotalAmount}{fb.itemsSummary ? ` · ${fb.itemsSummary}` : ''}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {/* Feedback & Associated Order Modal */}
      {selectedFeedbackId && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedFeedbackId(null)}
        >
          <div
            className="w-full max-w-lg rounded-3xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Feedback &amp; Order Details
                </h3>
                {detailData?.order?.orderNumber && (
                  <p className="text-xs text-slate-500 tabular-nums">
                    Order {detailData.order.orderNumber}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedFeedbackId(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 max-h-[75vh] overflow-y-auto space-y-4">
              {detailLoading || !detailData ? (
                <div className="py-10 flex items-center justify-center gap-2 text-xs font-semibold text-slate-500">
                  <Loader2 className="w-5 h-5 animate-spin text-[#4F46E5]" />
                  <span>Loading feedback & order details...</span>
                </div>
              ) : (
                <>
                  <div className="rounded-2xl bg-amber-50/60 border border-amber-200/80 p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-extrabold text-slate-900">
                        {detailData.customerName}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {renderStarsRow(detailData.overallRating, 'w-4 h-4')}
                        <span className="text-xs font-extrabold text-amber-700">
                          {detailData.overallRating}/5
                        </span>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 text-xs text-slate-700">
                      <span>Service Quality: {detailData.serviceQuality}/5</span>
                      <span>Cleanliness: {detailData.cleanlinessFinishing}/5</span>
                      <span>Delivery Exp: {detailData.deliveryExperience}/5</span>
                      <span>Staff Behaviour: {detailData.staffBehaviour}/5</span>
                    </div>
                    {detailData.comments && (
                      <p className="text-xs text-slate-800 bg-white rounded-xl p-2.5 border border-amber-200/60">
                        “{detailData.comments}”
                      </p>
                    )}
                  </div>

                  {detailData.order && (
                    <div className="rounded-2xl border border-slate-200 p-4 space-y-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-extrabold text-slate-900">
                          Order {detailData.order.orderNumber}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold">
                          {detailData.order.paymentStatus}
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        {(detailData.order.items || []).map((it: any) => (
                          <div
                            key={it.id}
                            className="flex items-center justify-between text-xs text-slate-700"
                          >
                            <span>
                              {it.quantity}x {it.service?.itemName || 'Garment'}
                              {it.service?.serviceType ? ` (${it.service.serviceType})` : ''}
                            </span>
                            <span className="font-semibold tabular-nums">
                              ₹{Number(it.unitPrice || 0) * Number(it.quantity || 1)}
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-slate-900 tabular-nums">
                        <span>Total Amount</span>
                        <span>
                          ₹{Number(detailData.order.totalAmount || 0)} (Paid ₹
                          {Number(detailData.order.paidAmount || 0)})
                        </span>
                      </div>

                      {detailData.order.publicToken && (
                        <button
                          type="button"
                          onClick={() => {
                            const url = `/track/${detailData.order.publicToken}`;
                            setSelectedFeedbackId(null);
                            if (onNavigate) onNavigate(url);
                            else window.open(url, '_blank');
                          }}
                          className="w-full py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Open Order Receipt</span>
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
