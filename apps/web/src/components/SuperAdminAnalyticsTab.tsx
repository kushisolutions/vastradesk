import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Clock,
  Eye,
  Globe,
  Laptop,
  Loader2,
  Monitor,
  RefreshCw,
  Search,
  Smartphone,
  Tablet,
  Trash2,
  CheckCircle2,
  ArrowDownToLine,
  MapPin,
  ExternalLink,
} from 'lucide-react';
import { apiFetch } from '../lib/apiClient';
import { toast } from './Toast';

interface AnalyticsSummary {
  totalVisits: number;
  uniqueVisitors: number;
  uniqueIps: number;
  liveActiveNow: number;
  avgDurationSeconds: number;
  fullScrollCount: number;
  fullScrollRatePct: number;
  deviceBreakdown: {
    Mobile: number;
    Tablet: number;
    Desktop: number;
  };
  topPages: Array<{
    path: string;
    visits: number;
    avgDurationSeconds: number;
    fullScrollRatePct: number;
  }>;
}

interface SiteVisitRecord {
  id: string;
  visitKey: string;
  visitorId: string;
  ipAddress: string;
  locationLabel?: string | null;
  locationUrl?: string | null;
  deviceType: string;
  deviceModel?: string | null;
  osName: string;
  browserName: string;
  screenWidth?: number | null;
  screenHeight?: number | null;
  path: string;
  referrer?: string | null;
  durationSeconds: number;
  maxScrollDepth: number;
  fullScrolled: boolean;
  userRole?: string | null;
  startedAt: string;
  lastSeenAt: string;
}

function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds || 0));
  if (s < 60) return `${s}s`;
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  if (mins < 60) return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs}h`;
}

function formatVisitTime(raw?: string): string {
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });
}

function isLiveRecently(lastSeenAt?: string): boolean {
  if (!lastSeenAt) return false;
  const ms = new Date(lastSeenAt).getTime();
  return !Number.isNaN(ms) && Date.now() - ms <= 2 * 60 * 1000;
}

function DeviceTypeIcon({ type }: { type: string }) {
  if (type === 'Mobile') return <Smartphone className="w-4 h-4 text-[#4F46E5]" />;
  if (type === 'Tablet') return <Tablet className="w-4 h-4 text-violet-600" />;
  return <Laptop className="w-4 h-4 text-emerald-600" />;
}

export const SuperAdminAnalyticsTab: React.FC = () => {
  const [range, setRange] = useState<'today' | '24h' | '7d' | '30d' | 'all'>('7d');
  const [deviceFilter, setDeviceFilter] = useState<'ALL' | 'Mobile' | 'Tablet' | 'Desktop'>('ALL');
  const [scrollFilter, setScrollFilter] = useState<'ALL' | 'FULL' | 'PARTIAL'>('ALL');
  const [roleFilter, setRoleFilter] = useState<'ALL' | 'GUEST' | 'STORE' | 'ADMIN'>('ALL');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [clearing, setClearing] = useState(false);

  const [summary, setSummary] = useState<AnalyticsSummary>({
    totalVisits: 0,
    uniqueVisitors: 0,
    uniqueIps: 0,
    liveActiveNow: 0,
    avgDurationSeconds: 0,
    fullScrollCount: 0,
    fullScrollRatePct: 0,
    deviceBreakdown: { Mobile: 0, Tablet: 0, Desktop: 0 },
    topPages: [],
  });
  const [visits, setVisits] = useState<SiteVisitRecord[]>([]);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(searchInput.trim()), 250);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        range,
        device: deviceFilter,
        scroll: scrollFilter,
        role: roleFilter,
        limit: '150',
      });
      if (debouncedSearch) qs.set('search', debouncedSearch);

      const res = await apiFetch(`/api/v1/admin/analytics?${qs.toString()}`, {
        bypassCache: true,
      });
      if (res?.summary) setSummary(res.summary);
      setVisits(Array.isArray(res?.visits) ? res.visits : []);
    } catch (err: any) {
      toast.error('Analytics Load Failed', err?.message || 'Could not load visitor analytics.');
    } finally {
      setLoading(false);
    }
  }, [range, deviceFilter, scrollFilter, roleFilter, debouncedSearch]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  const handleClearAllLogs = async () => {
    const confirmed = window.confirm(
      'Clear all recorded visitor analytics logs? This action cannot be undone.',
    );
    if (!confirmed) return;

    setClearing(true);
    try {
      await apiFetch('/api/v1/admin/analytics', { method: 'DELETE' });
      toast.success('Analytics Cleared', 'All visitor logs have been removed.');
      await loadAnalytics();
    } catch (err: any) {
      toast.error('Clear Failed', err?.message || 'Could not clear visitor analytics.');
    } finally {
      setClearing(false);
    }
  };

  const totalDeviceCount =
    (summary.deviceBreakdown.Mobile || 0) +
    (summary.deviceBreakdown.Tablet || 0) +
    (summary.deviceBreakdown.Desktop || 0);

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-4 sm:p-5 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#4F46E5]" />
            <span>Visitor Traffic, Device &amp; Scroll Telemetry</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Live tracking across public pages, customer portals, and store sessions · Super Admin Only
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-2xl bg-slate-100 dark:bg-slate-800 p-1 overflow-x-auto max-w-full">
            {(
              [
                { id: 'today', label: 'Today' },
                { id: '24h', label: '24h' },
                { id: '7d', label: '7 Days' },
                { id: '30d', label: '30 Days' },
                { id: 'all', label: 'All' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRange(opt.id)}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap transition ${
                  range === opt.id
                    ? 'bg-white dark:bg-slate-700 text-[#4F46E5] dark:text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void loadAnalytics()}
            disabled={loading}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 text-xs font-bold inline-flex items-center gap-1.5 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => void handleClearAllLogs()}
            disabled={clearing || summary.totalVisits === 0}
            className="px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 text-rose-700 dark:text-rose-300 text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 transition"
          >
            {clearing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
            <span>Clear</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 tabular-nums">
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-4 sm:p-5 shadow-2xs space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
            <span>Page Visits</span>
            <span className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-[#4F46E5] flex items-center justify-center">
              <Eye className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-baseline gap-2 flex-wrap">
            <p className="text-2xl sm:text-[28px] font-extrabold text-slate-900 dark:text-white">
              {summary.totalVisits.toLocaleString('en-IN')}
            </p>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              {summary.liveActiveNow} live
            </span>
          </div>
          <p className="text-[11px] text-slate-500">Active sessions in last 2 mins</p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-4 sm:p-5 shadow-2xs space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
            <span>Unique Visitors</span>
            <span className="w-8 h-8 rounded-xl bg-violet-50 dark:bg-violet-950/60 text-violet-600 flex items-center justify-center">
              <Globe className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-baseline gap-2 flex-wrap">
            <p className="text-2xl sm:text-[28px] font-extrabold text-slate-900 dark:text-white">
              {summary.uniqueVisitors.toLocaleString('en-IN')}
            </p>
            <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[10px] font-bold">
              {summary.uniqueIps} unique IPs
            </span>
          </div>
          <p className="text-[11px] text-slate-500">Distinct browsers &amp; IP addresses</p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-4 sm:p-5 shadow-2xs space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
            <span>Avg Time Spent</span>
            <span className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl sm:text-[28px] font-extrabold text-slate-900 dark:text-white">
            {formatDuration(summary.avgDurationSeconds)}
          </p>
          <p className="text-[11px] text-slate-500">Active visible engagement per page</p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-4 sm:p-5 shadow-2xs space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
            <span>Full Scroll Rate</span>
            <span className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 flex items-center justify-center">
              <ArrowDownToLine className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-baseline gap-2 flex-wrap">
            <p className="text-2xl sm:text-[28px] font-extrabold text-emerald-600 dark:text-emerald-400">
              {summary.fullScrollRatePct}%
            </p>
            <span className="text-[11px] font-bold text-slate-500">
              ({summary.fullScrollCount} full)
            </span>
          </div>
          <p className="text-[11px] text-slate-500">Reached ≥90% page height</p>
        </div>
      </section>

      {/* Device Breakdown + Top Pages */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Monitor className="w-4 h-4 text-[#4F46E5]" />
              <span>Device Type Breakdown</span>
            </h3>
            <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
              {totalDeviceCount} visits
            </span>
          </div>

          <div className="space-y-3 tabular-nums">
            {[
              {
                label: 'Mobile Phones',
                key: 'Mobile' as const,
                count: summary.deviceBreakdown.Mobile || 0,
                icon: <Smartphone className="w-4 h-4 text-[#4F46E5]" />,
                barClass: 'bg-[#4F46E5]',
              },
              {
                label: 'PC / Laptops',
                key: 'Desktop' as const,
                count: summary.deviceBreakdown.Desktop || 0,
                icon: <Laptop className="w-4 h-4 text-emerald-600" />,
                barClass: 'bg-emerald-500',
              },
              {
                label: 'Tablets / iPads',
                key: 'Tablet' as const,
                count: summary.deviceBreakdown.Tablet || 0,
                icon: <Tablet className="w-4 h-4 text-violet-600" />,
                barClass: 'bg-violet-500',
              },
            ].map((item) => {
              const pct = totalDeviceCount > 0 ? Math.round((item.count / totalDeviceCount) * 100) : 0;
              return (
                <div key={item.key} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-2">
                      {item.icon}
                      {item.label}
                    </span>
                    <span className="font-extrabold text-slate-900 dark:text-white">
                      {item.count} <span className="text-slate-400 font-semibold">({pct}%)</span>
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${item.barClass}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Top Visited Pages
            </h3>
            <span className="text-[11px] font-semibold text-slate-500">
              Engagement &amp; Scroll Completion
            </span>
          </div>

          {summary.topPages.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              No page visits recorded in this date range yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs tabular-nums">
              {summary.topPages.map((p) => (
                <div key={p.path} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 dark:text-slate-100 font-mono truncate">
                      {p.path}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold">
                      {p.visits} visits
                    </span>
                    <span className="text-slate-600 dark:text-slate-400 font-semibold w-14 text-right">
                      {formatDuration(p.avgDurationSeconds)}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold w-16 text-center ${
                        p.fullScrollRatePct >= 60
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                          : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {p.fullScrollRatePct}% full
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Filters & Live Visitor Log */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-4 sm:p-6 shadow-2xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
            Visitor Log ({visits.length})
          </h3>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
            <div className="col-span-2 relative min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search IP, path, OS, browser..."
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 text-xs"
              />
            </div>

            <select
              value={deviceFilter}
              onChange={(e) => setDeviceFilter(e.target.value as any)}
              aria-label="Filter by device type"
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 text-xs font-semibold"
            >
              <option value="ALL">All Devices</option>
              <option value="Mobile">Mobile Only</option>
              <option value="Desktop">PC / Laptop Only</option>
              <option value="Tablet">Tablet Only</option>
            </select>

            <select
              value={scrollFilter}
              onChange={(e) => setScrollFilter(e.target.value as any)}
              aria-label="Filter by scroll completion"
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 text-xs font-semibold"
            >
              <option value="ALL">All Scroll States</option>
              <option value="FULL">Full Scrolled (≥90%)</option>
              <option value="PARTIAL">Partial Scroll</option>
            </select>

            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as any)}
              aria-label="Filter by visitor role"
              className="col-span-2 sm:col-span-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 text-xs font-semibold"
            >
              <option value="ALL">All Users</option>
              <option value="GUEST">Public Guests</option>
              <option value="STORE">Store Owners / Staff</option>
              <option value="ADMIN">Super Admin</option>
            </select>
          </div>
        </div>

        {loading && visits.length === 0 ? (
          <div className="py-12 flex items-center justify-center text-slate-400">
            <Loader2 className="w-5 h-5 animate-spin mr-2" />
            <span className="text-xs font-semibold">Loading visitor analytics...</span>
          </div>
        ) : visits.length === 0 ? (
          <div className="py-12 text-center rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-400">
            No visitor sessions match your current filter.
          </div>
        ) : (
          <>
            {/* Mobile / Tablet Card List */}
            <div className="grid grid-cols-1 md:hidden gap-3">
              {visits.map((v) => {
                const live = isLiveRecently(v.lastSeenAt);
                return (
                  <div
                    key={v.id}
                    className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-800/40 p-3.5 space-y-2.5 text-xs tabular-nums"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {live && (
                            <span
                              title="Active now"
                              className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0"
                            />
                          )}
                          <span className="font-mono font-extrabold text-slate-900 dark:text-white">
                            {v.ipAddress}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-700 text-[10px] font-bold text-slate-700 dark:text-slate-200">
                            {v.userRole || 'GUEST'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5 font-mono truncate">
                          {v.path}
                        </p>
                      </div>

                      {v.fullScrolled ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-extrabold shrink-0">
                          <CheckCircle2 className="w-3 h-3" />
                          Full ({v.maxScrollDepth}%)
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-slate-200/70 dark:bg-slate-700 text-slate-700 dark:text-slate-300 text-[10px] font-bold shrink-0">
                          {v.maxScrollDepth}% scroll
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                      <span className="inline-flex items-center gap-1.5 font-semibold">
                        <DeviceTypeIcon type={v.deviceType} />
                        {v.deviceModel || v.deviceType} · {v.osName} · {v.browserName}
                        {v.screenWidth && v.screenHeight ? ` (${v.screenWidth}×${v.screenHeight})` : ''}
                      </span>
                    </div>

                    <div>
                      {v.locationUrl ? (
                        <a
                          href={v.locationUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={v.locationLabel || v.locationUrl}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 text-[#4F46E5] dark:text-indigo-300 text-[11px] font-bold transition"
                        >
                          <MapPin className="w-3 h-3 shrink-0" />
                          <span>Location Link</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-[10px] font-semibold">
                          Location not enabled
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-200/70 dark:border-slate-700/70 text-[11px]">
                      <span className="font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1">
                        <Clock className="w-3 h-3 text-amber-500" />
                        {formatDuration(v.durationSeconds)}
                      </span>
                      <span className="text-slate-500">{formatVisitTime(v.lastSeenAt)}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                    <th className="py-2.5 pr-3 font-bold">IP Address</th>
                    <th className="py-2.5 px-3 font-bold">Location</th>
                    <th className="py-2.5 px-3 font-bold">Device &amp; OS</th>
                    <th className="py-2.5 px-3 font-bold">Page</th>
                    <th className="py-2.5 px-3 font-bold">Time Spent</th>
                    <th className="py-2.5 px-3 font-bold">Scroll Depth</th>
                    <th className="py-2.5 pl-3 font-bold text-right">Last Seen (IST)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {visits.map((v) => {
                    const live = isLiveRecently(v.lastSeenAt);
                    return (
                      <tr key={v.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                        <td className="py-3 pr-3 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            {live && (
                              <span
                                title="Active within last 2 minutes"
                                className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0"
                              />
                            )}
                            <span className="font-mono font-extrabold text-slate-900 dark:text-white">
                              {v.ipAddress}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                              {v.userRole || 'GUEST'}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          {v.locationUrl ? (
                            <a
                              href={v.locationUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={v.locationLabel || v.locationUrl}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 text-[#4F46E5] dark:text-indigo-300 text-[11px] font-bold transition"
                            >
                              <MapPin className="w-3 h-3 shrink-0" />
                              <span>Location Link</span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 text-[10px] font-semibold">Not enabled</span>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2">
                            <DeviceTypeIcon type={v.deviceType} />
                            <div>
                              <p className="font-bold text-slate-900 dark:text-slate-100">
                                {v.deviceModel || v.deviceType} · {v.browserName}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {v.osName}
                                {v.screenWidth && v.screenHeight
                                  ? ` · ${v.screenWidth}×${v.screenHeight}`
                                  : ''}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 max-w-[180px]">
                          <p className="font-mono font-semibold text-slate-700 dark:text-slate-300 truncate">
                            {v.path}
                          </p>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap font-bold text-slate-900 dark:text-white">
                          {formatDuration(v.durationSeconds)}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <div className="w-16 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  v.fullScrolled ? 'bg-emerald-500' : 'bg-[#4F46E5]'
                                }`}
                                style={{ width: `${Math.min(100, Math.max(0, v.maxScrollDepth))}%` }}
                              />
                            </div>
                            {v.fullScrolled ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-extrabold">
                                <CheckCircle2 className="w-3 h-3" />
                                Full ({v.maxScrollDepth}%)
                              </span>
                            ) : (
                              <span className="text-[11px] font-semibold text-slate-500">
                                {v.maxScrollDepth}%
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 pl-3 text-right whitespace-nowrap text-slate-500 font-medium">
                          {formatVisitTime(v.lastSeenAt)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
};
