import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  RefreshCw,
  Phone,
  Calendar,
  Printer,
  CheckCircle2,
  PackageCheck,
  Truck,
  XCircle,
  Loader2,
  X,
  IndianRupee,
  Star,
  ChevronDown,
  Layers,
  Plus,
  Trash2,
  Scale,
} from 'lucide-react';
import { apiFetch } from '../lib/apiClient';
import { GarmentIcon } from '../components/GarmentIcon';
import { UpiQrCode } from '../components/UpiQrCode';
import { toast, confirmDialog } from '../components/Toast';
import { useLanguage } from '../lib/useLanguage';
import { tr, useCatalogTranslator } from '../lib/i18n';

export type OrderStatusFilter =
  | 'ALL_ACTIVE'
  | 'IN_PROCESS'
  | 'READY_FOR_PICKUP'
  | 'DELIVERED'
  | 'CANCELLED';

export type OrderDatePeriod = 'ALL' | 'WEEKLY' | 'MONTHLY' | 'YEARLY' | 'CUSTOM';

interface OrdersPageProps {
  tenant?: any;
  initialStatusFilter?: OrderStatusFilter;
  onNavigate?: (path: string) => void;
}

interface OrderLineItem {
  id: string;
  pricingUnit?: 'PIECE' | 'KG' | null;
  quantity: number;
  weightKg?: number | string | null;
  unitPrice?: number | string | null;
  itemNotes?: string | null;
  damagePhotoUrl?: string | null;
  service?: {
    id?: string;
    name?: string;
    itemName?: string;
    serviceType?: string;
    category?: string;
    pricingUnit?: 'PIECE' | 'KG' | null;
    minWeightKg?: number | string | null;
    basePrice?: number | string | null;
  } | null;
}

interface OrderRecord {
  id: string;
  orderNumber: string;
  status: string;
  rackLocation?: string | null;
  expressFee?: number;
  totalWeightKg?: number | string | null;
  totalAmount: number;
  paidAmount: number;
  paymentMode?: string | null;
  advanceMode?: string | null;
  garmentPhotos?: Array<{ url: string; note?: string }>;
  expressDelivery?: boolean;
  expectedDeliveryAt?: string | null;
  createdAt?: string;
  publicToken?: string;
  feedbackToken?: string | null;
  notes?: string | null;
  customer?: {
    id?: string;
    name?: string;
    phone?: string;
  } | null;
  items?: OrderLineItem[];
}

const PAGE_SIZE = 50;
const DEFAULT_RACK_OPTIONS = ['A-1', 'A-2', 'B-1', 'B-2', 'C-1', 'C-2', 'H-1', 'H-2'];

const EMPTY_COUNTS: Record<OrderStatusFilter, number> = {
  ALL_ACTIVE: 0,
  IN_PROCESS: 0,
  READY_FOR_PICKUP: 0,
  DELIVERED: 0,
  CANCELLED: 0,
};

function toWholeRupees(val: unknown): number {
  const num = Number(val ?? 0);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.round(num);
}

function formatWeightKg(val: unknown): string {
  const num = Number(val ?? 0);
  if (!Number.isFinite(num) || num <= 0) return '0 kg';
  const rounded = Number(num.toFixed(2));
  return Number.isInteger(rounded) ? `${rounded} kg` : `${rounded.toFixed(2)} kg`;
}

function toIsoInputDate(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function normalizeStatus(raw?: string): string {
  const s = String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');

  if (
    s === 'READY' ||
    s === 'READY_FOR_PICKUP' ||
    s === 'READY_ON_RACK' ||
    s === 'RACK_ASSIGNED'
  ) {
    return 'READY_FOR_PICKUP';
  }
  if (
    s === 'RECEIVED' ||
    s === 'IN_PROCESS' ||
    s === 'IN_PROGRESS' ||
    s === 'PROCESSING' ||
    s === 'WASHING' ||
    s === 'PENDING' ||
    s === 'NEW'
  ) {
    return 'IN_PROCESS';
  }
  if (s === 'DELIVERED' || s === 'COMPLETED' || s === 'PICKED_UP') {
    return 'DELIVERED';
  }
  if (s === 'CANCELLED' || s === 'CANCELED' || s === 'VOID') {
    return 'CANCELLED';
  }
  return s || 'IN_PROCESS';
}

function matchesStatusFilter(rawStatus: string | undefined, filter: OrderStatusFilter): boolean {
  const st = normalizeStatus(rawStatus);
  if (filter === 'ALL_ACTIVE') {
    return st !== 'DELIVERED' && st !== 'CANCELLED';
  }
  return st === filter;
}

function getPeriodRange(
  period: OrderDatePeriod,
  customFrom: string,
  customTo: string,
): { start: Date | null; end: Date | null } {
  const now = new Date();
  if (period === 'ALL') return { start: null, end: null };
  if (period === 'WEEKLY') {
    const start = new Date(now);
    start.setDate(start.getDate() - 7);
    start.setHours(0, 0, 0, 0);
    return { start, end: null };
  }
  if (period === 'MONTHLY') {
    const start = new Date(now);
    start.setDate(start.getDate() - 30);
    start.setHours(0, 0, 0, 0);
    return { start, end: null };
  }
  if (period === 'YEARLY') {
    const start = new Date(now);
    start.setFullYear(start.getFullYear() - 1);
    start.setHours(0, 0, 0, 0);
    return { start, end: null };
  }
  const start = customFrom ? new Date(`${customFrom}T00:00:00`) : null;
  const end = customTo ? new Date(`${customTo}T23:59:59.999`) : null;
  return {
    start: start && !Number.isNaN(start.getTime()) ? start : null,
    end: end && !Number.isNaN(end.getTime()) ? end : null,
  };
}

function matchesDatePeriod(
  order: OrderRecord,
  period: OrderDatePeriod,
  customFrom: string,
  customTo: string,
): boolean {
  if (period === 'ALL') return true;
  const rawDate = order.createdAt || order.expectedDeliveryAt;
  if (!rawDate) return true;
  const dt = new Date(rawDate);
  if (Number.isNaN(dt.getTime())) return true;

  const { start, end } = getPeriodRange(period, customFrom, customTo);
  if (start && dt < start) return false;
  if (end && dt > end) return false;
  return true;
}

function matchesSearchQuery(order: OrderRecord, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;

  const orderNo = String(order.orderNumber || '').toLowerCase();
  const rack = String(order.rackLocation || '').toLowerCase();
  const custName = String(order.customer?.name || '').toLowerCase();
  const custPhone = String(order.customer?.phone || '').toLowerCase();
  const itemsMatch = (order.items || []).some((it) => {
    const notes = String(it.itemNotes || '').toLowerCase();
    const svc = String(
      it.service?.name || it.service?.itemName || it.service?.serviceType || '',
    ).toLowerCase();
    return notes.includes(q) || svc.includes(q);
  });

  return (
    orderNo.includes(q) ||
    rack.includes(q) ||
    custName.includes(q) ||
    custPhone.includes(q) ||
    itemsMatch
  );
}

function formatShortDate(raw?: string | null): string {
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function parseItemChip(item: OrderLineItem) {
  const notes = String(item.itemNotes || '').trim();
  const svcName = String(item.service?.serviceType || '').trim();
  const rawGarment =
    notes.split('·')[0]?.trim() ||
    item.service?.itemName ||
    item.service?.name ||
    'Garment';
  const afterDot = notes.split('·')[1]?.trim() || '';
  const servicePart = afterDot.includes('—') ? afterDot.split('—')[0].trim() : afterDot;
  const rawCustomNote = afterDot.includes('—')
    ? afterDot.split('—').slice(1).join('—').trim()
    : !notes.includes('·')
      ? notes
      : '';
  const labelService = (servicePart || svcName || '')
    .replace(/\s*\(\d+(?:\.\d+)?\s*kg,\s*\d+\s*pcs\)\s*$/i, '')
    .trim();

  const normalizedNote = rawCustomNote
    .replace(/\s*\(\d+(?:\.\d+)?\s*kg,\s*\d+\s*pcs\)\s*$/i, '')
    .trim();
  const isDuplicateNote =
    !normalizedNote ||
    normalizedNote.toLowerCase() === labelService.toLowerCase() ||
    normalizedNote.toLowerCase() === rawGarment.toLowerCase() ||
    /^\d+(?:\.\d+)?\s*kg/i.test(normalizedNote);
  const customNote = isDuplicateNote ? '' : normalizedNote;

  const qty = Math.max(1, Number(item.quantity) || 1);
  const weightKg = Number(item.weightKg || 0);
  const pricingUnit: 'PIECE' | 'KG' =
    String(item.pricingUnit || item.service?.pricingUnit || '').toUpperCase() === 'KG' ||
    (!item.pricingUnit && weightKg > 0)
      ? 'KG'
      : 'PIECE';
  const minWeightKg = Number(item.service?.minWeightKg || 0);
  const billableWeightKg = pricingUnit === 'KG' ? Math.max(weightKg, minWeightKg) : 0;

  const rawUnitNum = Number(item.unitPrice ?? item.service?.basePrice);
  const hasExplicitUnit = Number.isFinite(rawUnitNum) && rawUnitNum > 0;
  const unitPrice = hasExplicitUnit ? toWholeRupees(rawUnitNum) : 0;

  const lineTotal =
    pricingUnit === 'KG' && billableWeightKg > 0
      ? toWholeRupees(billableWeightKg * (hasExplicitUnit ? rawUnitNum : unitPrice))
      : toWholeRupees(qty * unitPrice);

  const displayUnitPrice =
    unitPrice > 0
      ? unitPrice
      : pricingUnit === 'KG' && billableWeightKg > 0
        ? toWholeRupees(lineTotal / billableWeightKg)
        : toWholeRupees(lineTotal / qty);

  return {
    id: item.id,
    pricingUnit,
    qty,
    weightKg,
    unitPrice: displayUnitPrice,
    lineTotal,
    garmentName: rawGarment,
    serviceName: labelService,
    categoryName: item.service?.category || '',
    customNote,
    damagePhotoUrl: item.damagePhotoUrl || '',
  };
}

function rackStorageKey(tenantId?: string): string {
  return `vastradesk_custom_racks_${tenantId || 'default'}`;
}

function loadSavedRacks(tenantId?: string): string[] {
  try {
    const raw = window.localStorage.getItem(rackStorageKey(tenantId));
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.map((r) => String(r).trim()).filter(Boolean);
  } catch {
    return [];
  }
}

function persistCustomRacks(tenantId: string | undefined, racks: string[]) {
  try {
    window.localStorage.setItem(rackStorageKey(tenantId), JSON.stringify(racks.slice(-30)));
  } catch {
    // Ignore storage errors
  }
}

interface RackPopoverProps {
  order: OrderRecord;
  rackOptions: string[];
  customRacks: string[];
  rackCounts: Record<string, number>;
  disabled: boolean;
  onSelectRack: (nextRack: string) => Promise<void> | void;
  onAddCustomRack: (rack: string) => void;
  onRemoveCustomRack: (rack: string) => void;
  labelRack: string;
}

const RackPopover: React.FC<RackPopoverProps> = ({
  order,
  rackOptions,
  customRacks,
  rackCounts,
  disabled,
  onSelectRack,
  onAddCustomRack,
  onRemoveCustomRack,
  labelRack,
}) => {
  const [open, setOpen] = useState(false);
  const [manageMode, setManageMode] = useState(false);
  const [query, setQuery] = useState('');
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
        setManageMode(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setManageMode(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const trimmedQuery = query.trim();
  const filteredOptions = useMemo(() => {
    if (!trimmedQuery) return rackOptions;
    const q = trimmedQuery.toLowerCase();
    return rackOptions.filter((r) => r.toLowerCase().includes(q));
  }, [rackOptions, trimmedQuery]);

  const exactMatchExists = rackOptions.some(
    (r) => r.toLowerCase() === trimmedQuery.toLowerCase(),
  );

  const commitRack = async (rack: string) => {
    const clean = rack.trim();
    if (clean) onAddCustomRack(clean);
    setOpen(false);
    setManageMode(false);
    setQuery('');
    await onSelectRack(clean);
  };

  return (
    <div ref={wrapperRef} className="relative">
      <button
        type="button"
        disabled={disabled}
        aria-expanded={open}
        aria-label={`${labelRack} for ${order.orderNumber}`}
        onClick={() => {
          setOpen((v) => !v);
          setManageMode(false);
        }}
        className={`w-full sm:w-auto min-h-[40px] px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center justify-between sm:justify-start gap-2 transition disabled:opacity-50 ${
          order.rackLocation
            ? 'border-indigo-200 bg-indigo-50/80 text-indigo-900 hover:bg-indigo-100/80'
            : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
        }`}
      >
        <span className="inline-flex items-center gap-1.5">
          <Layers className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
          <span>{order.rackLocation ? `${labelRack} ${order.rackLocation}` : labelRack}</span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={`Select rack for ${order.orderNumber}`}
          className="fixed sm:absolute inset-x-3 sm:inset-x-auto bottom-3 sm:bottom-auto sm:top-full sm:right-0 sm:mt-2 z-50 sm:w-80 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xl space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
              {manageMode ? 'Manage Custom Racks' : 'Assign Rack'}
            </span>
            <div className="flex items-center gap-2">
              {order.rackLocation && !manageMode && (
                <button
                  type="button"
                  onClick={() => void commitRack('')}
                  className="text-[11px] font-bold text-rose-600 hover:text-rose-700"
                >
                  Clear ({order.rackLocation})
                </button>
              )}
              {customRacks.length > 0 && (
                <button
                  type="button"
                  onClick={() => setManageMode((m) => !m)}
                  className="text-[11px] font-bold text-indigo-600 hover:text-indigo-700"
                >
                  {manageMode ? 'Done' : 'Edit'}
                </button>
              )}
            </div>
          </div>

          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && trimmedQuery) {
                e.preventDefault();
                void commitRack(trimmedQuery);
              }
            }}
            placeholder="Search or type rack (e.g. D-1, Saree-2)..."
            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
          />

          <div className="grid grid-cols-3 gap-1.5 max-h-44 overflow-y-auto pr-0.5">
            {filteredOptions.map((rack) => {
              const active = order.rackLocation === rack;
              const isCustom = customRacks.includes(rack);
              const count = rackCounts[rack] || 0;
              return (
                <div key={rack} className="relative flex items-center">
                  <button
                    type="button"
                    onClick={() => {
                      if (manageMode && isCustom) {
                        onRemoveCustomRack(rack);
                        return;
                      }
                      void commitRack(active ? '' : rack);
                    }}
                    className={`w-full px-2 py-1.5 rounded-xl border text-left transition flex items-center justify-between gap-1 ${
                      manageMode && isCustom
                        ? 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100'
                        : active
                          ? 'bg-[#4F46E5] border-[#4F46E5] text-white'
                          : 'bg-white border-slate-200 text-slate-800 hover:border-indigo-300 hover:bg-indigo-50/50'
                    }`}
                  >
                    <span className="text-[11px] font-bold truncate">{rack}</span>
                    {manageMode && isCustom ? (
                      <Trash2 className="w-3 h-3 shrink-0" />
                    ) : (
                      count > 0 && (
                        <span
                          className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded-full tabular-nums ${
                            active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {count}
                        </span>
                      )
                    )}
                  </button>
                </div>
              );
            })}
          </div>

          {trimmedQuery && !exactMatchExists && (
            <button
              type="button"
              onClick={() => void commitRack(trimmedQuery)}
              className="w-full px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Save &amp; Assign &ldquo;{trimmedQuery}&rdquo;</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export const OrdersPage: React.FC<OrdersPageProps> = ({
  tenant,
  initialStatusFilter = 'ALL_ACTIVE',
  onNavigate,
}) => {
  const { lang } = useLanguage();
  const tCat = useCatalogTranslator(lang);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [serverCounts, setServerCounts] = useState<Record<OrderStatusFilter, number> | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [customRacks, setCustomRacks] = useState<string[]>(() => loadSavedRacks(tenant?.id));

  const [statusFilter, setStatusFilter] = useState<OrderStatusFilter>(initialStatusFilter);
  const [orderTypeFilter, setOrderTypeFilter] = useState<'ALL' | 'PICKUP' | 'WALKIN'>('ALL');
  const [datePeriod, setDatePeriod] = useState<OrderDatePeriod>('ALL');
  const [customFrom, setCustomFrom] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return toIsoInputDate(d);
  });
  const [customTo, setCustomTo] = useState<string>(() => toIsoInputDate(new Date()));
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [checkoutOrder, setCheckoutOrder] = useState<OrderRecord | null>(null);
  const [collectAmount, setCollectAmount] = useState<string>('');
  const [collectMode, setCollectMode] = useState<'CASH' | 'UPI'>('UPI');
  const [completingPickup, setCompletingPickup] = useState(false);

  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const lastInitialFilterRef = useRef<OrderStatusFilter>(initialStatusFilter);
  const hasLoadedOrdersRef = useRef(false);
  hasLoadedOrdersRef.current = orders.length > 0;

  useEffect(() => {
    setCustomRacks(loadSavedRacks(tenant?.id));
  }, [tenant?.id]);

  useEffect(() => {
    if (lastInitialFilterRef.current !== initialStatusFilter) {
      lastInitialFilterRef.current = initialStatusFilter;
      setStatusFilter(initialStatusFilter);
    }
  }, [initialStatusFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const rackOptions = useMemo(() => {
    const seen = new Set<string>(DEFAULT_RACK_OPTIONS);
    for (const r of customRacks) seen.add(r);
    for (const o of orders) {
      const rack = String(o.rackLocation || '').trim();
      if (rack) seen.add(rack);
    }
    return Array.from(seen);
  }, [customRacks, orders]);

  const rackCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const o of orders) {
      const st = normalizeStatus(o.status);
      if (st === 'DELIVERED' || st === 'CANCELLED') continue;
      const rack = String(o.rackLocation || '').trim();
      if (rack) map[rack] = (map[rack] || 0) + 1;
    }
    return map;
  }, [orders]);

  const handleAddCustomRack = useCallback(
    (rack: string) => {
      const clean = rack.trim();
      if (!clean || DEFAULT_RACK_OPTIONS.includes(clean)) return;
      setCustomRacks((prev) => {
        if (prev.includes(clean)) return prev;
        const next = [...prev, clean];
        persistCustomRacks(tenant?.id, next);
        return next;
      });
    },
    [tenant?.id],
  );

  const handleRemoveCustomRack = useCallback(
    (rack: string) => {
      setCustomRacks((prev) => {
        const next = prev.filter((r) => r !== rack);
        persistCustomRacks(tenant?.id, next);
        return next;
      });
    },
    [tenant?.id],
  );

  const buildOrdersUrl = useCallback(
    (offsetValue: number) => {
      const params = new URLSearchParams();
      params.set('limit', String(PAGE_SIZE));
      params.set('offset', String(offsetValue));
      if (datePeriod !== 'ALL') params.set('period', datePeriod);
      if (datePeriod === 'CUSTOM') {
        if (customFrom) params.set('from', customFrom);
        if (customTo) params.set('to', customTo);
      }
      if (orderTypeFilter !== 'ALL') params.set('orderType', orderTypeFilter);
      if (debouncedSearch) params.set('q', debouncedSearch);
      return `/api/v1/orders?${params.toString()}`;
    },
    [datePeriod, customFrom, customTo, orderTypeFilter, debouncedSearch],
  );

  const fetchOrdersPage = useCallback(
    async ({
      offset = 0,
      append = false,
      manual = false,
    }: {
      offset?: number;
      append?: boolean;
      manual?: boolean;
    } = {}) => {
      if (append) setLoadingMore(true);
      else if (manual || hasLoadedOrdersRef.current) setRefreshing(true);
      else setLoading(true);

      try {
        const res = await apiFetch(buildOrdersUrl(offset)).catch(() => null);
        const list: OrderRecord[] = Array.isArray(res)
          ? res
          : Array.isArray(res?.items)
            ? res.items
            : Array.isArray(res?.orders)
              ? res.orders
              : [];
        const serverHasMore =
          typeof res?.hasMore === 'boolean' ? res.hasMore : list.length === PAGE_SIZE;

        setOrders((prev) => {
          if (!append) return list;
          const seen = new Set(prev.map((o) => o.id));
          const merged = [...prev];
          for (const row of list) {
            if (!seen.has(row.id)) {
              seen.add(row.id);
              merged.push(row);
            }
          }
          return merged;
        });

        if (res?.counts && typeof res.counts === 'object') {
          setServerCounts({
            ALL_ACTIVE: Number(res.counts.ALL_ACTIVE ?? 0),
            IN_PROCESS: Number(res.counts.IN_PROCESS ?? 0),
            READY_FOR_PICKUP: Number(res.counts.READY_FOR_PICKUP ?? 0),
            DELIVERED: Number(res.counts.DELIVERED ?? 0),
            CANCELLED: Number(res.counts.CANCELLED ?? 0),
          });
        } else {
          setServerCounts(null);
        }
        setHasMore(serverHasMore);
      } finally {
        setLoading(false);
        setLoadingMore(false);
        setRefreshing(false);
      }
    },
    [buildOrdersUrl],
  );

  useEffect(() => {
    void fetchOrdersPage({ offset: 0, append: false });
  }, [fetchOrdersPage]);

  const handleLoadMore = useCallback(() => {
    if (loading || loadingMore || !hasMore) return;
    void fetchOrdersPage({ offset: orders.length, append: true });
  }, [loading, loadingMore, hasMore, orders.length, fetchOrdersPage]);

  useEffect(() => {
    const node = loadMoreRef.current;
    if (!node || !hasMore || loading) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !loadingMore) {
          handleLoadMore();
        }
      },
      { rootMargin: '220px' },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, loading, loadingMore, handleLoadMore]);

  const dateAndSearchFilteredOrders = useMemo(() => {
    return orders.filter(
      (o) =>
        matchesDatePeriod(o, datePeriod, customFrom, customTo) &&
        matchesSearchQuery(o, debouncedSearch),
    );
  }, [orders, datePeriod, customFrom, customTo, debouncedSearch]);

  const counts = useMemo<Record<OrderStatusFilter, number>>(() => {
    if (serverCounts && datePeriod === 'ALL' && !debouncedSearch) {
      return serverCounts;
    }
    const next: Record<OrderStatusFilter, number> = { ...EMPTY_COUNTS };
    for (const o of dateAndSearchFilteredOrders) {
      const st = normalizeStatus(o.status);
      if (st !== 'DELIVERED' && st !== 'CANCELLED') next.ALL_ACTIVE += 1;
      if (st === 'IN_PROCESS') next.IN_PROCESS += 1;
      if (st === 'READY_FOR_PICKUP') next.READY_FOR_PICKUP += 1;
      if (st === 'DELIVERED') next.DELIVERED += 1;
      if (st === 'CANCELLED') next.CANCELLED += 1;
    }
    return next;
  }, [serverCounts, datePeriod, debouncedSearch, dateAndSearchFilteredOrders]);

  const visibleOrders = useMemo(() => {
    return dateAndSearchFilteredOrders.filter((o) =>
      matchesStatusFilter(o.status, statusFilter),
    );
  }, [dateAndSearchFilteredOrders, statusFilter]);

  const handleAssignRack = async (order: OrderRecord, nextRack: string) => {
    const prevRack = order.rackLocation ?? null;
    const normalizedNext = nextRack || null;
    setBusyOrderId(order.id);
    setOrders((prev) =>
      prev.map((row) =>
        row.id === order.id ? { ...row, rackLocation: normalizedNext } : row,
      ),
    );
    try {
      const updated = await apiFetch(`/api/v1/orders/${order.id}/rack`, {
        method: 'PATCH',
        body: JSON.stringify({ rackLocation: nextRack || '' }),
      });
      const rec = updated?.order || updated;
      setOrders((prev) =>
        prev.map((row) =>
          row.id === order.id
            ? { ...row, ...rec, rackLocation: rec?.rackLocation ?? normalizedNext }
            : row,
        ),
      );
      toast.success(
        nextRack ? `Rack ${nextRack} assigned` : 'Rack unassigned',
        `Updated rack for order ${order.orderNumber}.`,
      );
    } catch (err: any) {
      setOrders((prev) =>
        prev.map((row) =>
          row.id === order.id ? { ...row, rackLocation: prevRack } : row,
        ),
      );
      toast.error('Rack assignment failed', err?.message || 'Could not update rack assignment.');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleCancelOrder = async (order: OrderRecord) => {
    const displayTotal = toWholeRupees(order.totalAmount);
    const confirmed = await confirmDialog({
      title: `Cancel Order · ${order.orderNumber}`,
      message: `Are you sure you want to cancel order ${order.orderNumber} for ${
        order.customer?.name || 'Customer'
      }? It will move to the Cancelled filter.`,
      metaLabel: 'Order Total',
      metaValue: `₹${displayTotal}`,
      confirmText: 'Cancel Order',
      cancelText: 'Keep Order',
      destructive: true,
    });
    if (!confirmed) return;

    setBusyOrderId(order.id);
    try {
      await apiFetch(`/api/v1/orders/${order.id}/cancel`, { method: 'PATCH' });
      const prevNorm = normalizeStatus(order.status);
      setOrders((prev) =>
        prev.map((row) => (row.id === order.id ? { ...row, status: 'CANCELLED' } : row)),
      );
      if (prevNorm !== 'CANCELLED') {
        setServerCounts((prev) =>
          prev
            ? {
                ...prev,
                ALL_ACTIVE:
                  prevNorm === 'IN_PROCESS' || prevNorm === 'READY_FOR_PICKUP'
                    ? Math.max(0, prev.ALL_ACTIVE - 1)
                    : prev.ALL_ACTIVE,
                IN_PROCESS:
                  prevNorm === 'IN_PROCESS'
                    ? Math.max(0, prev.IN_PROCESS - 1)
                    : prev.IN_PROCESS,
                READY_FOR_PICKUP:
                  prevNorm === 'READY_FOR_PICKUP'
                    ? Math.max(0, prev.READY_FOR_PICKUP - 1)
                    : prev.READY_FOR_PICKUP,
                CANCELLED: prev.CANCELLED + 1,
              }
            : prev,
        );
      }
      toast.success(`Order ${order.orderNumber} cancelled`, 'Moved to Cancelled filter.');
    } catch (err: any) {
      toast.error('Cancellation failed', err?.message || 'Could not cancel order.');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleMarkReady = async (order: OrderRecord) => {
    setBusyOrderId(order.id);
    try {
      const updated = await apiFetch(`/api/v1/orders/${order.id}/ready`, {
        method: 'PATCH',
        body: JSON.stringify(order.rackLocation ? { rackLocation: order.rackLocation } : {}),
      });
      const rec = updated?.order || updated;
      const prevNorm = normalizeStatus(order.status);
      const nextStatus = 'READY';

      setOrders((prev) =>
        prev.map((row) =>
          row.id === order.id
            ? {
                ...row,
                ...(rec && typeof rec === 'object' ? rec : {}),
                status: nextStatus,
                rackLocation: rec?.rackLocation ?? row.rackLocation,
              }
            : row,
        ),
      );
      if (prevNorm !== 'READY_FOR_PICKUP') {
        setServerCounts((prev) =>
          prev
            ? {
                ...prev,
                IN_PROCESS: Math.max(0, prev.IN_PROCESS - 1),
                READY_FOR_PICKUP: prev.READY_FOR_PICKUP + 1,
              }
            : prev,
        );
      }
      toast.success(
        `Order ${order.orderNumber} ready for pickup`,
        order.rackLocation ? `Placed on Rack ${order.rackLocation}.` : 'Customer notified on WhatsApp.',
      );
    } catch (err: any) {
      toast.error('Update failed', err?.message || 'Could not mark order as Ready to Pickup.');
    } finally {
      setBusyOrderId(null);
    }
  };

  const openDeliverModal = (order: OrderRecord) => {
    const rawDue = Math.max(0, Number(order.totalAmount || 0) - Number(order.paidAmount || 0));
    setCheckoutOrder(order);
    setCollectAmount(String(toWholeRupees(rawDue)));
    setCollectMode('UPI');
  };

  const handleConfirmDeliver = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkoutOrder) return;

    const rawDue = Math.max(
      0,
      Number(checkoutOrder.totalAmount || 0) - Number(checkoutOrder.paidAmount || 0),
    );
    const maxDueWhole = toWholeRupees(rawDue);
    const enteredWhole = toWholeRupees(collectAmount);
    const extraPaid = Math.min(maxDueWhole, enteredWhole);

    setCompletingPickup(true);
    try {
      const updated = await apiFetch(`/api/v1/orders/${checkoutOrder.id}/deliver`, {
        method: 'PATCH',
        body: JSON.stringify({
          amountPaidNow: extraPaid,
          paymentMode: collectMode,
          deliverNow: true,
        }),
      });
      const rec = updated?.order || updated;
      const prevNorm = normalizeStatus(checkoutOrder.status);
      const nextStatus = 'DELIVERED';

      setOrders((prev) =>
        prev.map((row) =>
          row.id === checkoutOrder.id
            ? {
                ...row,
                ...(rec && typeof rec === 'object' ? rec : {}),
                status: nextStatus,
                paidAmount:
                  rec?.paidAmount !== undefined
                    ? toWholeRupees(rec.paidAmount)
                    : toWholeRupees(Number(checkoutOrder.paidAmount || 0) + extraPaid),
              }
            : row,
        ),
      );
      if (prevNorm !== 'DELIVERED') {
        setServerCounts((prev) =>
          prev
            ? {
                ...prev,
                ALL_ACTIVE: Math.max(0, prev.ALL_ACTIVE - 1),
                READY_FOR_PICKUP:
                  prevNorm === 'READY_FOR_PICKUP'
                    ? Math.max(0, prev.READY_FOR_PICKUP - 1)
                    : prev.READY_FOR_PICKUP,
                IN_PROCESS:
                  prevNorm === 'IN_PROCESS'
                    ? Math.max(0, prev.IN_PROCESS - 1)
                    : prev.IN_PROCESS,
                DELIVERED: prev.DELIVERED + 1,
              }
            : prev,
        );
      }
      setCheckoutOrder(null);
      toast.success(
        `Order ${checkoutOrder.orderNumber} delivered`,
        extraPaid > 0
          ? `Collected ₹${extraPaid.toLocaleString('en-IN')} via ${collectMode}.`
          : 'Marked as delivered.',
      );
    } catch (err: any) {
      toast.error('Delivery failed', err?.message || 'Could not complete delivery.');
    } finally {
      setCompletingPickup(false);
    }
  };

  const statusTabs: Array<{ key: OrderStatusFilter; label: string }> = [
    { key: 'ALL_ACTIVE', label: tr('All Active', lang) },
    { key: 'IN_PROCESS', label: tr('In Process', lang) },
    { key: 'READY_FOR_PICKUP', label: tr('Ready on Rack', lang) },
    { key: 'DELIVERED', label: tr('Delivered', lang) },
    { key: 'CANCELLED', label: tr('Cancelled', lang) },
  ];

  const periodTabs: Array<{ key: OrderDatePeriod; label: string }> = [
    { key: 'ALL', label: tr('All Time', lang) },
    { key: 'WEEKLY', label: tr('Weekly', lang) },
    { key: 'MONTHLY', label: tr('Monthly', lang) },
    { key: 'YEARLY', label: tr('Yearly', lang) },
    { key: 'CUSTOM', label: tr('Custom Range', lang) },
  ];

  const modalRawDue = checkoutOrder
    ? Math.max(0, Number(checkoutOrder.totalAmount || 0) - Number(checkoutOrder.paidAmount || 0))
    : 0;
  const modalDueWhole = toWholeRupees(modalRawDue);
  const modalCollectedWhole = toWholeRupees(collectAmount);

  return (
    <div className="max-w-[1440px] mx-auto px-3 sm:px-7 py-3.5 sm:py-6 space-y-3.5 sm:space-y-5">
      {/* Header & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h1 className="text-2xl sm:text-[28px] font-extrabold text-slate-900 tracking-tight">
          {tr('Orders & Rack Tracking', lang)}
        </h1>

        <div className="flex items-center gap-2">
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={tr('Search order #, phone, name, or rack...', lang)}
              className="w-full pl-9 pr-8 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="p-1 text-slate-400 hover:text-slate-600 absolute right-2 top-1/2 -translate-y-1/2"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => fetchOrdersPage({ offset: 0, append: false, manual: true })}
            disabled={refreshing}
            title={tr('Refresh Orders', lang)}
            className="p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 shrink-0 transition"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Status & Time-Range Filters */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-3.5 shadow-2xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto sm:flex-wrap pb-0.5">
            {statusTabs.map((tab) => {
              const active = statusFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setStatusFilter(tab.key)}
                  className={`px-3 sm:px-3.5 py-1.5 rounded-full text-xs font-bold border whitespace-nowrap shrink-0 transition tabular-nums ${
                    active
                      ? 'bg-[#161B2E] text-white border-[#161B2E] shadow-2xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {tab.label} ({counts[tab.key] ?? 0})
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto sm:flex-wrap pb-0.5">
            {periodTabs.map((p) => {
              const active = datePeriod === p.key;
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => setDatePeriod(p.key)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border whitespace-nowrap shrink-0 transition ${
                    active
                      ? 'bg-[#4F46E5] text-white border-[#4F46E5]'
                      : 'bg-[#F8FAFC] text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1 rounded-xl bg-slate-100/90 p-1 text-xs">
            {(
              [
                { key: 'ALL', label: 'All Orders' },
                { key: 'PICKUP', label: 'Doorstep Pickup' },
                { key: 'WALKIN', label: 'Walk-in' },
              ] as const
            ).map((opt) => {
              const active = orderTypeFilter === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setOrderTypeFilter(opt.key)}
                  className={`px-3 py-1 rounded-lg font-bold transition ${
                    active
                      ? opt.key === 'PICKUP'
                        ? 'bg-[#4F46E5] text-white shadow-2xs'
                        : 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {datePeriod === 'CUSTOM' && (
          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-start sm:justify-end gap-3 text-xs">
            <label className="flex items-center gap-2 font-semibold text-slate-700">
              <span>{tr('From', lang)}</span>
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-900 tabular-nums"
              />
            </label>
            <label className="flex items-center gap-2 font-semibold text-slate-700">
              <span>{tr('To', lang)}</span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-900 tabular-nums"
              />
            </label>
          </div>
        )}
      </div>

      {/* Orders List */}
      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-44 rounded-3xl bg-slate-100 animate-pulse" />
          ))}
        </div>
      ) : visibleOrders.length === 0 ? (
        <div className="bg-white border border-slate-200/80 rounded-3xl p-10 text-center space-y-1">
          <p className="text-sm font-bold text-slate-800">{tr('No matching orders found', lang)}</p>
          <p className="text-xs text-slate-400">
            {tr('Try changing the period, status filter, or search query.', lang)}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleOrders.map((order) => {
            const st = normalizeStatus(order.status);
            const isInProcess = st === 'IN_PROCESS';
            const isReady = st === 'READY_FOR_PICKUP';
            const isDelivered = st === 'DELIVERED';
            const isCancelled = st === 'CANCELLED';

            const inProcessDone = isReady || isDelivered;
            const readyDone = isDelivered;

            const expressFeeVal = toWholeRupees(order.expressFee || 0);
            const isExpressOrder = Boolean(order.expressDelivery) || expressFeeVal > 0;
            const orderWeightVal = Number(order.totalWeightKg || 0);
            const hasKgOrder =
              orderWeightVal > 0 ||
              (order.items || []).some(
                (it) =>
                  String(it.pricingUnit || it.service?.pricingUnit || '').toUpperCase() === 'KG' ||
                  Number(it.weightKg || 0) > 0,
              );
            const totalAmount = toWholeRupees(order.totalAmount || 0);
            const paidAmount = toWholeRupees(order.paidAmount || 0);
            const balanceDue = Math.max(0, totalAmount - paidAmount);
            const isBusy = busyOrderId === order.id;

            const orderTasks: Array<{ type: string; status: string }> = Array.isArray(
              (order as any).deliveryTasks,
            )
              ? (order as any).deliveryTasks
              : [];
            const pickupTask = orderTasks.find((t) => t.type === 'PICKUP');
            const dropTask = orderTasks.find(
              (t) => t.type === 'DROP' && t.status !== 'FAILED',
            );
            const isDoorstepPickup = Boolean(
              pickupTask ||
                dropTask ||
                String(order.orderNumber || '').toUpperCase().startsWith('PK-'),
            );
            const awaitingRiderPickup = Boolean(
              isDoorstepPickup && pickupTask && pickupTask.status !== 'COMPLETED',
            );
            const awaitingBillEstimate = Boolean(
              isDoorstepPickup &&
                !awaitingRiderPickup &&
                ((order.items || []).length === 0 || totalAmount <= 0),
            );
            const inRiderDropQueue = Boolean(
              isDoorstepPickup &&
                isReady &&
                dropTask?.status !== 'COMPLETED',
            );

            return (
              <div
                key={order.id}
                className="bg-white border border-slate-200/80 rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-2xs space-y-3.5 sm:space-y-4"
              >
                {isCancelled ? (
                  <div className="flex items-center justify-center pb-3.5 border-b border-slate-100">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                      <XCircle className="w-3.5 h-3.5" />
                      <span>{tr('Cancelled', lang)}</span>
                    </span>
                  </div>
                ) : (
                  <div
                    role="group"
                    aria-label={tr('Order progress', lang)}
                    className="grid grid-cols-3 sm:flex sm:items-center sm:gap-3 pb-3.5 border-b border-slate-100 text-[11px] sm:text-xs"
                  >
                    {/* Step 1: In Process */}
                    <div className="flex flex-col sm:flex-row items-center gap-1.5 sm:gap-2 min-w-0 text-center sm:text-left shrink-0">
                      <span
                        className={`w-6 h-6 rounded-full border inline-flex items-center justify-center shrink-0 transition-colors ${
                          inProcessDone
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : isInProcess
                              ? 'bg-emerald-50 border-emerald-500 text-emerald-700 animate-pulse'
                              : 'bg-slate-50 border-slate-200 text-slate-400'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      </span>
                      <span
                        className={`truncate ${
                          inProcessDone || isInProcess
                            ? 'font-semibold text-slate-900'
                            : 'font-medium text-slate-400'
                        }`}
                      >
                        {tr('In Process', lang)}
                      </span>
                      {isInProcess && (
                        <span className="hidden md:inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-semibold">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                          Active
                        </span>
                      )}
                    </div>

                    <div className="hidden sm:block flex-1 h-[2px] min-w-[20px] rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 transition-all duration-300"
                        style={{ width: inProcessDone ? '100%' : '0%' }}
                      />
                    </div>

                    {/* Step 2: Ready */}
                    <div className="flex flex-col sm:flex-row items-center gap-1.5 sm:gap-2 min-w-0 text-center sm:text-left shrink-0">
                      <span
                        className={`w-6 h-6 rounded-full border inline-flex items-center justify-center shrink-0 transition-colors ${
                          readyDone
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : isReady
                              ? 'bg-emerald-50 border-emerald-500 text-emerald-700 animate-pulse'
                              : 'bg-slate-50 border-slate-200 text-slate-400'
                        }`}
                      >
                        <PackageCheck className="w-3.5 h-3.5" />
                      </span>
                      <span
                        className={`truncate ${
                          readyDone || isReady
                            ? 'font-semibold text-slate-900'
                            : 'font-medium text-slate-400'
                        }`}
                      >
                        {tr('Ready', lang)}
                      </span>
                      {order.rackLocation && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-bold text-slate-700 tabular-nums shrink-0">
                          {order.rackLocation}
                        </span>
                      )}
                      {isReady && (
                        <span className="hidden md:inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-semibold">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                          Active
                        </span>
                      )}
                    </div>

                    <div className="hidden sm:block flex-1 h-[2px] min-w-[20px] rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 transition-all duration-300"
                        style={{ width: readyDone ? '100%' : '0%' }}
                      />
                    </div>

                    {/* Step 3: Delivered */}
                    <div className="flex flex-col sm:flex-row items-center gap-1.5 sm:gap-2 min-w-0 text-center sm:text-left shrink-0">
                      <span
                        className={`w-6 h-6 rounded-full border inline-flex items-center justify-center shrink-0 transition-colors ${
                          isDelivered
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'bg-slate-50 border-slate-200 text-slate-400'
                        }`}
                      >
                        <Truck className="w-3.5 h-3.5" />
                      </span>
                      <span
                        className={`truncate ${
                          isDelivered
                            ? 'font-semibold text-slate-900'
                            : 'font-medium text-slate-400'
                        }`}
                      >
                        {tr('Delivered', lang)}
                      </span>
                    </div>
                  </div>
                )}

                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="space-y-3 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold text-slate-900 tabular-nums">
                        {order.orderNumber}
                      </span>

                      {hasKgOrder && orderWeightVal > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-[10px] font-bold tabular-nums inline-flex items-center gap-1">
                          <Scale className="w-3 h-3" />
                          <span>{formatWeightKg(orderWeightVal)}</span>
                        </span>
                      )}

                      {isExpressOrder && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-[10px] font-bold tabular-nums">
                          Express{expressFeeVal > 0 ? ` · +₹${expressFeeVal}` : ''}
                        </span>
                      )}

                      {order.publicToken && (
                        <button
                          type="button"
                          onClick={() => {
                            const url = `/track/${order.publicToken}`;
                            if (onNavigate) onNavigate(url);
                            else window.open(url, '_blank');
                          }}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1"
                        >
                          <span>{tr('Customer Slip & QR', lang)}</span>
                          <Printer className="w-3 h-3 text-slate-400" />
                        </button>
                      )}

                      {order.feedbackToken &&
                        String(order.status || '').toUpperCase() === 'DELIVERED' &&
                        String(tenant?.planTier || '').toUpperCase() === 'PRO' && (
                          <button
                            type="button"
                            onClick={() => {
                              const url = `${window.location.origin}/feedback/${order.feedbackToken}`;
                              if (navigator.clipboard?.writeText) {
                                navigator.clipboard
                                  .writeText(url)
                                  .then(() => toast.success('Customer feedback link copied!'))
                                  .catch(() => window.open(url, '_blank'));
                              } else {
                                window.open(url, '_blank');
                              }
                            }}
                            className="px-2.5 py-1 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-[11px] font-bold text-amber-800 inline-flex items-center gap-1"
                          >
                            <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                            <span>Feedback Link</span>
                          </button>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
                      <span className="font-bold text-slate-800">
                        {order.customer?.name || 'Customer'}
                      </span>
                      {order.customer?.phone && (
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Phone className="w-3.5 h-3.5 text-slate-400" />
                          {order.customer.phone}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Calendar className="w-3.5 h-3.5 text-slate-400" />
                        {tr('Expected Date', lang)}: {formatShortDate(order.expectedDeliveryAt)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      {(order.items || []).map((item) => {
                        const chip = parseItemChip(item);
                        const isKgChip = chip.pricingUnit === 'KG' && chip.weightKg > 0;
                        return (
                          <div
                            key={chip.id}
                            className="max-w-full px-2.5 py-1.5 rounded-xl border border-slate-200/90 bg-[#F8FAFC] inline-flex flex-wrap items-center gap-1.5 sm:gap-2 text-xs tabular-nums"
                          >
                            {isKgChip ? (
                              <Scale className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                            ) : (
                              <GarmentIcon
                                garmentName={chip.garmentName}
                                categoryName={chip.categoryName}
                                size="sm"
                              />
                            )}
                            <span className="font-semibold text-slate-800">
                              {isKgChip
                                ? `${formatWeightKg(chip.weightKg)} (${chip.qty} pcs) · ${tCat(chip.garmentName)}`
                                : `${chip.qty} × ${tCat(chip.garmentName)}`}
                              {chip.serviceName ? ` (${tCat(chip.serviceName)})` : ''}
                            </span>
                            <span className="text-slate-500 font-medium">
                              {isKgChip
                                ? `(₹${chip.unitPrice}/kg = ₹${chip.lineTotal})`
                                : `(₹${chip.unitPrice} = ₹${chip.lineTotal})`}
                            </span>
                            {chip.customNote && (
                              <span className="px-1.5 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">
                                {chip.customNote}
                              </span>
                            )}
                            {chip.damagePhotoUrl && (
                              <a
                                href={chip.damagePhotoUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[10px] font-bold text-indigo-600 underline"
                              >
                                Photo
                              </a>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {Array.isArray(order.garmentPhotos) && order.garmentPhotos.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {order.garmentPhotos.map((p, idx) => (
                          <a
                            key={idx}
                            href={p.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-indigo-600"
                          >
                            <img
                              src={p.url}
                              alt={p.note || `Photo ${idx + 1}`}
                              className="w-5 h-5 rounded object-cover"
                            />
                            <span>{p.note || `Photo ${idx + 1}`}</span>
                          </a>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end justify-between gap-3 shrink-0 tabular-nums">
                    <div className="flex sm:block items-center justify-between gap-2 p-3 rounded-2xl bg-[#F8FAFC] border border-slate-100 sm:bg-transparent sm:border-0 sm:p-0 text-left sm:text-right space-y-0.5">
                      <p className="text-lg font-extrabold text-slate-900">₹{totalAmount}</p>
                      <p className="text-[11px] text-slate-500">
                        {tr('Paid', lang)} ₹{paidAmount}
                        {paidAmount > 0 && (order.paymentMode || order.advanceMode)
                          ? ` (${String(order.paymentMode || order.advanceMode).toUpperCase()})`
                          : ''}{' '}
                        ·{' '}
                        <span
                          className={
                            balanceDue > 0
                              ? 'text-rose-600 font-bold'
                              : 'text-emerald-600 font-bold'
                          }
                        >
                          {tr('Balance', lang)} ₹{balanceDue}
                        </span>
                      </p>
                    </div>

                    {!isDelivered && !isCancelled && (
                      <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto">
                        <RackPopover
                          order={order}
                          rackOptions={rackOptions}
                          customRacks={customRacks}
                          rackCounts={rackCounts}
                          disabled={isBusy}
                          onSelectRack={(nextRack) => handleAssignRack(order, nextRack)}
                          onAddCustomRack={handleAddCustomRack}
                          onRemoveCustomRack={handleRemoveCustomRack}
                          labelRack={tr('Rack', lang)}
                        />

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleCancelOrder(order)}
                          className="min-h-[40px] sm:order-3 px-3 py-2 rounded-xl border border-rose-200 bg-rose-50/70 hover:bg-rose-100/80 text-rose-700 text-xs font-bold inline-flex items-center justify-center gap-1 transition disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>{tr('Cancel', lang)}</span>
                        </button>

                        {!isReady ? (
                          awaitingRiderPickup ? (
                            <button
                              type="button"
                              disabled
                              title="Rider must mark bag picked up before this order can be marked Ready for Drop."
                              className="col-span-2 sm:col-span-1 sm:order-2 min-h-[42px] sm:min-h-0 px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-not-allowed"
                            >
                              <PackageCheck className="w-3.5 h-3.5" />
                              <span>
                                {pickupTask?.status === 'EN_ROUTE'
                                  ? 'Partner En Route'
                                  : 'Awaiting Pickup'}
                              </span>
                            </button>
                          ) : awaitingBillEstimate ? (
                            <button
                              type="button"
                              onClick={() =>
                                onNavigate?.(
                                  `/?pickupOrderId=${encodeURIComponent(order.id)}`,
                                )
                              }
                              className="col-span-2 sm:col-span-1 sm:order-2 min-h-[42px] sm:min-h-0 px-3.5 py-2 rounded-xl bg-[#EEF2FF] border border-[#C7D2FE] hover:bg-indigo-100 text-[#4338CA] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition"
                            >
                              <PackageCheck className="w-3.5 h-3.5" />
                              <span>Add Items &amp; Bill in POS</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleMarkReady(order)}
                              className="col-span-2 sm:col-span-1 sm:order-2 min-h-[42px] sm:min-h-0 px-3.5 py-2 rounded-xl bg-[#4F46E5] hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-2xs transition disabled:opacity-50"
                            >
                              <PackageCheck className="w-3.5 h-3.5" />
                              <span>
                                {isDoorstepPickup
                                  ? 'Ready for Drop'
                                  : tr('Ready to Pickup', lang)}
                              </span>
                            </button>
                          )
                        ) : inRiderDropQueue ? (
                          <button
                            type="button"
                            onClick={() => onNavigate?.('/dispatch')}
                            title="Order is in the Delivery Partner Drop Queue. The delivery partner will mark it delivered upon UPI/Cash collection."
                            className="col-span-2 sm:col-span-1 sm:order-2 min-h-[42px] sm:min-h-0 px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-emerald-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>
                              {dropTask?.status === 'EN_ROUTE'
                                ? 'Partner Out for Drop'
                                : 'In Drop Queue'}
                            </span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => openDeliverModal(order)}
                            className="col-span-2 sm:col-span-1 sm:order-2 min-h-[42px] sm:min-h-0 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-2xs transition disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>
                              {balanceDue > 0
                                ? `${tr('Collect', lang)} ₹${balanceDue} & ${tr('Deliver', lang)}`
                                : tr('Mark Delivered', lang)}
                            </span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          {/* Lazy-load scroll sentinel */}
          <div ref={loadMoreRef} className="pt-2 pb-6 flex items-center justify-center">
            {loadingMore ? (
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin text-[#4F46E5]" />
                <span>{tr('Loading next 50 orders...', lang)}</span>
              </div>
            ) : hasMore ? (
              <button
                type="button"
                onClick={handleLoadMore}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700"
              >
                Load Next 50 Orders
              </button>
            ) : (
              <span className="text-[11px] font-medium text-slate-400">
                {tr('All matching orders loaded', lang)}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Pickup & Payment Modal */}
      {checkoutOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-2xs flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-hidden overscroll-contain">
          <div className="bg-white border border-slate-200 rounded-t-3xl sm:rounded-3xl max-w-md w-full p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] shadow-2xl space-y-5 max-h-[90dvh] overflow-y-auto overscroll-contain">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  {tr('Complete Pickup', lang)} · {checkoutOrder.orderNumber}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {checkoutOrder.customer?.name} · Rack{' '}
                  {checkoutOrder.rackLocation || 'Unassigned'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutOrder(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmDeliver} className="space-y-4">
              <div className="rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-4 flex items-center justify-between text-xs tabular-nums">
                <span className="font-semibold text-slate-600">{tr('Balance Due', lang)}</span>
                <span className="text-base font-extrabold text-slate-900">
                  ₹{modalDueWhole.toLocaleString('en-IN')}
                </span>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-800">
                  {tr('Amount Collected Now (₹)', lang)}
                </label>
                <div className="relative">
                  <IndianRupee className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="number"
                    step="1"
                    min={0}
                    max={modalDueWhole}
                    value={collectAmount}
                    onChange={(e) => setCollectAmount(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-bold text-slate-900 tabular-nums"
                  />
                </div>
                <p className="text-[11px] font-semibold text-slate-500 tabular-nums">
                  {collectMode === 'UPI'
                    ? `UPI Amount: ₹${modalCollectedWhole.toLocaleString('en-IN')}`
                    : `Cash Amount: ₹${modalCollectedWhole.toLocaleString('en-IN')}`}
                </p>
              </div>

              <div className="flex items-center gap-2">
                {(['CASH', 'UPI'] as const).map((m) => (
                  <button
                    key={tr(m, lang)}
                    type="button"
                    onClick={() => {
                      setCollectMode(m);
                      setCollectAmount(String(toWholeRupees(collectAmount)));
                    }}
                    className={`flex-1 py-2 rounded-xl border text-xs font-bold transition ${
                      collectMode === m
                        ? 'bg-[#4F46E5] text-white border-[#4F46E5]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {tr(m, lang)}
                  </button>
                ))}
              </div>

              {collectMode === 'UPI' && modalCollectedWhole > 0 && (
                <UpiQrCode
                  upiId={tenant?.upiId}
                  payeeName={tenant?.name || 'VastraDesk Store'}
                  amount={modalCollectedWhole}
                  orderNumber={checkoutOrder.orderNumber}
                  compact
                />
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCheckoutOrder(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={completingPickup}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
                >
                  {completingPickup && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{tr('Confirm & Deliver', lang)}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};