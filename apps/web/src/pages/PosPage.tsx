import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Search,
  Phone,
  User,
  Plus,
  Minus,
  Trash2,
  Zap,
  Calendar,
  FileText,
  Camera,
  CheckCircle2,
  Loader2,
  Sparkles,
  Droplets,
  Flame,
  Wind,
  Scissors,
  Footprints,
  ShoppingBag,
  ShieldCheck,
  Tag,
  X,
  MessageCircle,
  Printer,
  ExternalLink,
  ArrowRight,
  ReceiptText,
  Lock,
  Split,
  Scale,
  ChevronDown,
  Check,
  Truck,
} from 'lucide-react';
import { apiFetch } from '../lib/apiClient';
import { GarmentIcon } from '../components/GarmentIcon';
import { UpiQrCode } from '../components/UpiQrCode';
import {
  CustomerRecognitionStrip,
  type CustomerLookupStats,
} from '../components/CustomerRecognitionStrip';
import {
  CustomerHistoryDrawer,
} from '../components/CustomerHistoryDrawer';
import { pickLabel, useLanguage } from '../lib/useLanguage';
import { tr, useCatalogTranslator } from '../lib/i18n';
import { resolveGarmentImageUrl } from '../lib/garmentCatalogMedia';

interface PosPageProps {
  tenant?: any;
  isActive?: boolean;
  pickupOrderId?: string | null;
  onClearPickupOrderId?: () => void;
  onOrderCreated?: (order: any) => void;
  onOrderCreatedRedirect?: () => void;
}

interface EditingPickupOrder {
  id: string;
  orderNumber: string;
  publicToken?: string;
  status: string;
  customerName: string;
  customerPhone: string;
  addressLine?: string;
  pincode?: string;
  slotWindow?: string;
  notes?: string | null;
  pickupTaskNotes?: string | null;
  pickupProofPhotoUrl?: string | null;
  expectedDeliveryAt?: string | null;
  expressDelivery?: boolean;
  paidAmount?: number;
  paymentMode?: string | null;
  garmentPhotos?: OrderPhotoProof[];
  items?: Array<{
    id: string;
    serviceId: string;
    pricingUnit?: string;
    quantity: number;
    weightKg?: number | string | null;
    unitPrice: number | string;
    itemNotes?: string | null;
    damagePhotoUrl?: string | null;
    service?: {
      id: string;
      itemName: string;
      serviceType: string;
      category: string;
      pricingUnit?: string;
      minWeightKg?: number | string | null;
    } | null;
  }>;
}

interface CatalogRateEntry {
  id: string;
  categoryId: string;
  categoryName: string;
  categoryNameTe?: string | null;
  garmentTypeId: string;
  garmentTypeName: string;
  garmentTypeNameTe?: string | null;
  garmentSlug?: string | null;
  imageUrl?: string | null;
  isPopular?: boolean;
  isGarmentEnabled?: boolean;
  defaultTurnaroundDays: number;
  serviceId: string;
  serviceName: string;
  serviceNameTe?: string | null;
  pricingUnit?: 'PIECE' | 'KG';
  minWeightKg?: number | null;
  basePrice: number;
  isVisibleInPos: boolean;
}

interface EnabledStoreService {
  id: string;
  name: string;
  nameTe?: string | null;
}

interface GarmentSeed {
  key: string;
  garmentName: string;
  garmentNameTe?: string | null;
  garmentSlug?: string | null;
  categoryName: string;
  categoryNameTe?: string | null;
  defaultTurnaroundDays: number;
  isPopular?: boolean;
  isGarmentEnabled?: boolean;
  imageUrl?: string;
}

interface GarmentOption extends GarmentSeed {
  ratesByService: Map<string, CatalogRateEntry>;
}

interface CartLineItem {
  lineKey: string;
  rateId: string;
  garmentKey: string;
  garmentName: string;
  categoryName: string;
  serviceName: string;
  unitPrice: number;
  quantity: number;
  note?: string;
  photoUrl?: string;
}

interface KgLineItem {
  lineKey: string;
  rateId: string;
  label: string;
  serviceName: string;
  ratePerKg: number;
  minWeightKg: number;
  weightKg: number;
  piecesInBag: number;
  note?: string;
}

interface DeliverySlotInfo {
  date: string;
  totalBooked: number;
  expressBooked: number;
  totalLimit: number;
  expressLimit: number;
  totalRemaining: number | null;
  expressRemaining: number | null;
  isFull: boolean;
  isExpressFull: boolean;
}

interface OrderPhotoProof {
  url: string;
  note?: string;
}

interface CreatedOrderSlipSnapshot {
  order: any;
  customerName: string;
  customerPhone: string;
  deliveryDate: string;
  expressDelivery: boolean;
  advancePaid: number;
  advanceMode: 'CASH' | 'UPI';
  items: CartLineItem[];
  kgItems: KgLineItem[];
  totalPieces: number;
  totalWeightKg: number;
  itemsSubtotal: number;
  expressFee: number;
  gstAmount: number;
  grandTotal: number;
  balanceDue: number;
  garmentPhotos: OrderPhotoProof[];
}

const KG_SERVICE_OPTIONS = [
  'Dry Clean',
  'Wash & Iron',
  'Wash & Fold',
  'Steam Iron',
  'Regular Iron',
] as const;

type KgServiceOption = (typeof KG_SERVICE_OPTIONS)[number];

const RECENT_STORAGE_KEY = 'vastradesk_pos_recent_garments_v1';
const KG_MODE_STORAGE_KEY = 'vastradesk_pos_kg_mode_v1';

function readSavedKgMode(tenantId?: string): boolean {
  try {
    const raw = window.sessionStorage.getItem(`${KG_MODE_STORAGE_KEY}_${tenantId || 'default'}`);
    return raw === '1';
  } catch {
    return false;
  }
}

function writeSavedKgMode(tenantId: string | undefined, enabled: boolean) {
  try {
    const key = `${KG_MODE_STORAGE_KEY}_${tenantId || 'default'}`;
    if (enabled) window.sessionStorage.setItem(key, '1');
    else window.sessionStorage.removeItem(key);
  } catch {
    // ignore
  }
}

function getServiceIcon(serviceName: string) {
  const s = (serviceName || '').toLowerCase();
  if (s.includes('press') || s.includes('iron') || s.includes('steam')) return Flame;
  if (s.includes('wash') || s.includes('fold') || s.includes('starch') || s.includes('softener')) {
    return Droplets;
  }
  if (s.includes('roll') || s.includes('polish') || s.includes('bridal') || s.includes('care')) {
    return Sparkles;
  }
  if (s.includes('shoe')) return Footprints;
  if (s.includes('bag') || s.includes('curtain') || s.includes('carpet') || s.includes('toy')) {
    return ShoppingBag;
  }
  if (s.includes('stitch') || s.includes('alter')) return Scissors;
  if (s.includes('express')) return Zap;
  if (
    s.includes('sanitiz') ||
    s.includes('odor') ||
    s.includes('antiseptic') ||
    s.includes('stain')
  ) {
    return ShieldCheck;
  }
  if (s.includes('dry clean')) return Wind;
  return Tag;
}

const KgServiceDropdown: React.FC<{
  value: string;
  onChange: (nextService: KgServiceOption) => void;
}> = ({ value, onChange }) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const selected: KgServiceOption = (KG_SERVICE_OPTIONS as readonly string[]).includes(value)
    ? (value as KgServiceOption)
    : 'Wash & Fold';

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const ActiveIcon = getServiceIcon(selected);

  return (
    <div ref={containerRef} className="relative space-y-1 sm:col-span-2">
      <span className="block text-[11px] font-bold text-slate-700">Service</span>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`w-full px-3.5 py-2.5 rounded-2xl border bg-[#F8FAFC] text-xs font-bold text-slate-900 flex items-center justify-between gap-2 transition ${
          open
            ? 'border-emerald-500 ring-2 ring-emerald-500/20 bg-white'
            : 'border-slate-200 hover:border-slate-300 hover:bg-white'
        }`}
      >
        <span className="inline-flex items-center gap-2 min-w-0">
          <ActiveIcon className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span className="truncate">{selected}</span>
        </span>
        <ChevronDown
          className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="KG Service options"
          className="absolute left-0 right-0 top-full mt-1.5 z-40 max-h-56 overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl space-y-0.5"
        >
          {KG_SERVICE_OPTIONS.map((svc) => {
            const Icon = getServiceIcon(svc);
            const active = svc === selected;
            return (
              <button
                key={svc}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  onChange(svc);
                  setOpen(false);
                }}
                className={`w-full px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-between gap-2 transition ${
                  active
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                    : 'text-slate-700 hover:bg-slate-50 border border-transparent'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <Icon
                    className={`w-3.5 h-3.5 ${
                      active ? 'text-emerald-600' : 'text-slate-400'
                    }`}
                  />
                  <span>{svc}</span>
                </span>
                {active && <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

function toWholeAmount(val: unknown): number {
  const num = Number(val ?? 0);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.round(num);
}

function roundMoney2(val: unknown): number {
  const num = Number(val ?? 0);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Number(num.toFixed(2));
}

function roundWeight2(val: unknown): number {
  const num = Number(val ?? 0);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Number(num.toFixed(2));
}

function formatRupeesNoDecimal(val: unknown): string {
  return `₹${toWholeAmount(val).toLocaleString('en-IN')}`;
}

function formatRupeesExact(val: unknown): string {
  const num = roundMoney2(val);
  if (Number.isInteger(num)) return `₹${num.toLocaleString('en-IN')}`;
  return `₹${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatKgLabel(val: unknown): string {
  const num = roundWeight2(val);
  if (Number.isInteger(num)) return `${num} kg`;
  return `${num.toFixed(2)} kg`;
}

function splitServiceNames(raw: string): string[] {
  return String(raw || '')
    .split('+')
    .map((s) => s.trim())
    .filter(Boolean);
}

function joinServiceNames(names: string[]): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const n of names) {
    const clean = String(n || '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out.join(' + ');
}

const CachedGarmentTileVisual: React.FC<{
  garmentName: string;
  categoryName: string;
  imageUrl?: string;
  slug?: string | null;
}> = ({ garmentName, categoryName, imageUrl, slug }) => {
  const cleanUrl = resolveGarmentImageUrl(garmentName, imageUrl, slug);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [cleanUrl]);

  if (cleanUrl && !failed) {
    return (
      <img
        src={cleanUrl}
        alt={garmentName}
        loading="lazy"
        decoding="async"
        className="w-full h-full object-contain select-none"
        onError={() => setFailed(true)}
      />
    );
  }

  return (
    <GarmentIcon
      garmentName={garmentName}
      categoryName={categoryName}
      size="xl"
      className="w-full h-full border-0 bg-white rounded-2xl"
    />
  );
};

function isServiceActiveFlag(raw: any): boolean {
  if (typeof raw?.isActive === 'boolean') return raw.isActive;
  if (typeof raw?.active === 'boolean') return raw.active;
  if (typeof raw?.isActive === 'string') return raw.isActive.trim().toLowerCase() === 'true';
  return false;
}

async function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read selected image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const maxDim = 1200;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

function addDaysIsoDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export const PosPage: React.FC<PosPageProps> = ({
  tenant,
  isActive = true,
  pickupOrderId = null,
  onClearPickupOrderId,
  onOrderCreated,
  onOrderCreatedRedirect,
}) => {
  const { lang } = useLanguage();
  const tCat = useCatalogTranslator(lang);
  const [backgroundSyncing, setBackgroundSyncing] = useState(true);
  const [categoryTeMap, setCategoryTeMap] = useState<Record<string, string>>({});
  const [visibleTileLimit, setVisibleTileLimit] = useState(36);
  const [recentGarmentKeys, setRecentGarmentKeys] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(RECENT_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const recordRecentGarment = useCallback((key: string) => {
    setRecentGarmentKeys((prev) => {
      const next = [key, ...prev.filter((k) => k !== key)].slice(0, 16);
      try {
        window.localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);
  const [rates, setRates] = useState<CatalogRateEntry[]>([]);
  const [enabledServices, setEnabledServices] = useState<EnabledStoreService[]>([]);
  const [catalogGarmentsSeed, setCatalogGarmentsSeed] = useState<GarmentSeed[]>([]);
  const [categories, setCategories] = useState<string[]>(['Popular']);
  const [selectedCategory, setSelectedCategory] = useState<string>('Popular');
  const [garmentSearch, setGarmentSearch] = useState('');
  const [serviceSearch, setServiceSearch] = useState('');

  const [selectedGarmentKey, setSelectedGarmentKey] = useState<string | null>(null);
  const [activeLineKey, setActiveLineKey] = useState<string | null>(null);
  const [cart, setCart] = useState<CartLineItem[]>([]);

  // Exclusive KG Mode toggle persisted across section switches in sessionStorage
  const [showKgSection, setShowKgSection] = useState<boolean>(() => readSavedKgMode(tenant?.id));
  useEffect(() => {
    setShowKgSection(readSavedKgMode(tenant?.id));
  }, [tenant?.id]);

  const toggleKgSection = useCallback(
    (nextOrUpdater: boolean | ((prev: boolean) => boolean)) => {
      setShowKgSection((prev) => {
        const next = typeof nextOrUpdater === 'function' ? nextOrUpdater(prev) : nextOrUpdater;
        writeSavedKgMode(tenant?.id, next);
        return next;
      });
    },
    [tenant?.id],
  );

  const [kgItems, setKgItems] = useState<KgLineItem[]>([]);
  const [kgRateId, setKgRateId] = useState<string>('');
  const [kgLabel, setKgLabel] = useState<string>('Wash & Fold');
  const [kgServiceName, setKgServiceName] = useState<string>('Wash & Fold');
  const [kgRatePerKg, setKgRatePerKg] = useState<string>('');
  const [kgMinWeight, setKgMinWeight] = useState<string>('');
  const [kgWeightInput, setKgWeightInput] = useState<string>('');
  const [kgPiecesInput, setKgPiecesInput] = useState<string>('');
  const [kgNoteInput, setKgNoteInput] = useState<string>('');

  const [showNoteDrawer, setShowNoteDrawer] = useState(false);
  const [itemNoteDraft, setItemNoteDraft] = useState('');
  const [itemPhotoDraft, setItemPhotoDraft] = useState('');
  const [orderPhotos, setOrderPhotos] = useState<OrderPhotoProof[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [deliverySlots, setDeliverySlots] = useState<DeliverySlotInfo[]>([]);
  const [slotLimits, setSlotLimits] = useState<{ totalLimit: number; expressLimit: number }>({
    totalLimit: Number(tenant?.dailyDeliverySlotLimit || 0),
    expressLimit: Number(tenant?.dailyExpressSlotLimit || 0),
  });

  const [customerPhone, setCustomerPhone] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerSuggestions, setCustomerSuggestions] = useState<
    Array<{ id: string; name: string; phone: string }>
  >([]);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupMatch, setLookupMatch] = useState<{
    found: boolean;
    customerId: string | null;
    stats: CustomerLookupStats | null;
  }>({ found: false, customerId: null, stats: null });
  const [historyDrawerOpen, setHistoryDrawerOpen] = useState(false);

  const [deliveryPreset, setDeliveryPreset] = useState<0 | 1 | 2 | 3 | null>(3);
  const [deliveryDate, setDeliveryDate] = useState<string>(() => addDaysIsoDate(3));
  const [expressDelivery, setExpressDelivery] = useState(false);
  const [advancePaidRaw, setAdvancePaidRaw] = useState<string>('');
  const [advanceMode, setAdvanceMode] = useState<'CASH' | 'UPI'>('CASH');

  const [mobilePane, setMobilePane] = useState<'catalog' | 'bill'>('catalog');
  const [submitting, setSubmitting] = useState(false);
  const [lastCreatedOrder, setLastCreatedOrder] = useState<any | null>(null);
  const [orderSlip, setOrderSlip] = useState<CreatedOrderSlipSnapshot | null>(null);
  const [editingPickupOrder, setEditingPickupOrder] = useState<EditingPickupOrder | null>(null);
  const [loadingPickupOrder, setLoadingPickupOrder] = useState(false);
  const [pickupLoadError, setPickupLoadError] = useState<string | null>(null);
  const hydratedPickupItemsForIdRef = useRef<string | null>(null);

  const exitPickupBillingMode = useCallback(() => {
    setEditingPickupOrder(null);
    setPickupLoadError(null);
    hydratedPickupItemsForIdRef.current = null;
    setCart([]);
    setKgItems([]);
    toggleKgSection(false);
    setSelectedGarmentKey(null);
    setActiveLineKey(null);
    setCustomerPhone('');
    setCustomerName('');
    setCustomerSuggestions([]);
    setLookupMatch({ found: false, customerId: null, stats: null });
    setAdvancePaidRaw('');
    setExpressDelivery(false);
    setItemNoteDraft('');
    setItemPhotoDraft('');
    setOrderPhotos([]);
    setDeliveryPreset(3);
    setDeliveryDate(addDaysIsoDate(3));
    onClearPickupOrderId?.();
  }, [onClearPickupOrderId, toggleKgSection]);

  useEffect(() => {
    if (!pickupOrderId) {
      setEditingPickupOrder(null);
      setPickupLoadError(null);
      hydratedPickupItemsForIdRef.current = null;
      return;
    }

    let cancelled = false;
    setLoadingPickupOrder(true);
    setPickupLoadError(null);

    void apiFetch(`/api/v1/dispatch/orders/${encodeURIComponent(pickupOrderId)}`, {
      suppress401Log: true,
      bypassCache: true,
    })
      .then((order: any) => {
        if (cancelled) return;
        const phone10 = String(order?.customer?.phone || '')
          .replace(/\D/g, '')
          .slice(-10);
        const custName = String(order?.customer?.name || '').trim();
        const pickupTask = Array.isArray(order?.deliveryTasks)
          ? order.deliveryTasks.find((t: any) => t.type === 'PICKUP') || order.deliveryTasks[0]
          : null;
        const addressLine =
          order?.pickupInquiry?.addressLine ||
          pickupTask?.addressLine ||
          order?.customer?.address ||
          '';
        const pincode = order?.pickupInquiry?.pincode || pickupTask?.pincode || '';
        const slotWindow = order?.pickupInquiry?.slotWindow || pickupTask?.slotWindow || '';

        const parsed: EditingPickupOrder = {
          id: String(order.id),
          orderNumber: String(order.orderNumber || ''),
          publicToken: order.publicToken ? String(order.publicToken) : undefined,
          status: String(order.status || 'IN_PROCESS'),
          customerName: custName,
          customerPhone: phone10,
          addressLine,
          pincode,
          slotWindow,
          notes: order.notes ?? null,
          pickupTaskNotes: pickupTask?.notes ?? null,
          pickupProofPhotoUrl: pickupTask?.proofPhotoKey ?? null,
          expectedDeliveryAt: order.expectedDeliveryAt ?? null,
          expressDelivery: Boolean(order.expressDelivery),
          paidAmount: Number(order.paidAmount || 0),
          paymentMode: order.paymentMode ?? null,
          garmentPhotos: Array.isArray(order.garmentPhotos) ? order.garmentPhotos : [],
          items: Array.isArray(order.items) ? order.items : [],
        };

        setEditingPickupOrder(parsed);
        hydratedPickupItemsForIdRef.current = null;
        setCustomerPhone(phone10);
        setCustomerName(custName);
        setCustomerSuggestions([]);
        setExpressDelivery(Boolean(parsed.expressDelivery));
        setAdvancePaidRaw(
          parsed.paidAmount && parsed.paidAmount > 0 ? String(Math.round(parsed.paidAmount)) : '',
        );
        if (parsed.paymentMode === 'UPI' || parsed.paymentMode === 'CASH') {
          setAdvanceMode(parsed.paymentMode);
        }
        setOrderPhotos(parsed.garmentPhotos || []);
        if (parsed.expectedDeliveryAt) {
          const expDate = new Date(parsed.expectedDeliveryAt);
          if (!Number.isNaN(expDate.getTime())) {
            const iso = expDate.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
            const todayIso = addDaysIsoDate(0);
            if (iso >= todayIso) {
              setDeliveryPreset(null);
              setDeliveryDate(iso);
            }
          }
        }
        setCart([]);
        setKgItems([]);
        setSelectedGarmentKey(null);
        setActiveLineKey(null);
      })
      .catch((err: any) => {
        if (cancelled) return;
        setPickupLoadError(err?.message || 'Could not load doorstep pickup order for billing.');
      })
      .finally(() => {
        if (!cancelled) setLoadingPickupOrder(false);
      });

    return () => {
      cancelled = true;
    };
  }, [pickupOrderId]);

  useEffect(() => {
    if (!editingPickupOrder) return;
    if (hydratedPickupItemsForIdRef.current === editingPickupOrder.id) return;
    const rawItems = editingPickupOrder.items || [];
    if (rawItems.length === 0) {
      hydratedPickupItemsForIdRef.current = editingPickupOrder.id;
      return;
    }
    if (backgroundSyncing && rates.length === 0) return;

    hydratedPickupItemsForIdRef.current = editingPickupOrder.id;
    const nextCart: CartLineItem[] = [];
    const nextKg: KgLineItem[] = [];

    for (let idx = 0; idx < rawItems.length; idx++) {
      const it = rawItems[idx];
      const unit = String(it.pricingUnit || it.service?.pricingUnit || 'PIECE').toUpperCase();
      const garmentName = String(it.service?.itemName || 'Garment').trim();
      const serviceName = String(it.service?.serviceType || 'Dry Clean').trim();
      const categoryName = String(it.service?.category || 'General').trim();
      const matchedRate =
        rates.find((r) => r.id === it.serviceId) ||
        rates.find(
          (r) =>
            r.garmentTypeName.toLowerCase() === garmentName.toLowerCase() &&
            r.serviceName.toLowerCase() === serviceName.toLowerCase(),
        );
      const resolvedRateId = matchedRate?.id || it.serviceId;
      const resolvedCategory = matchedRate?.categoryName || categoryName;
      const resolvedGarment = matchedRate?.garmentTypeName || garmentName;
      const resolvedService = matchedRate?.serviceName || serviceName;

      if (unit === 'KG') {
        nextKg.push({
          lineKey: `pickup-kg-${it.id || idx}`,
          rateId: resolvedRateId,
          label: `${resolvedGarment} · ${resolvedService}`,
          serviceName: resolvedService,
          ratePerKg: Number(it.unitPrice || matchedRate?.basePrice || 0),
          minWeightKg: Number(matchedRate?.minWeightKg || it.service?.minWeightKg || 0),
          weightKg: Number(it.weightKg || 1),
          piecesInBag: Math.max(1, Number(it.quantity || 1)),
        });
      } else {
        const garmentKey = `${resolvedCategory.toLowerCase()}::${resolvedGarment.toLowerCase()}`;
        nextCart.push({
          lineKey: `pickup-piece-${it.id || idx}`,
          rateId: resolvedRateId,
          garmentKey,
          garmentName: resolvedGarment,
          categoryName: resolvedCategory,
          serviceName: resolvedService,
          unitPrice: toWholeAmount(it.unitPrice || matchedRate?.basePrice || 0),
          quantity: Math.max(1, Number(it.quantity || 1)),
          ...(it.damagePhotoUrl ? { photoUrl: it.damagePhotoUrl } : {}),
        });
      }
    }

    setCart(nextCart);
    setKgItems(nextKg);
    if (nextKg.length > 0 && nextCart.length === 0) {
      toggleKgSection(true);
    }
  }, [editingPickupOrder, rates, backgroundSyncing, toggleKgSection]);

  useEffect(() => {
    document.body.classList.toggle('has-order-slip', Boolean(orderSlip));
    return () => {
      document.body.classList.remove('has-order-slip');
    };
  }, [orderSlip]);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const normalizedPlanTier = String(tenant?.planTier || 'TRIAL').toUpperCase();
  const canAttachConditionPhotos = normalizedPlanTier !== 'STARTER';

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3200);
  }, []);

  const applyCatalogSections = useCallback(
    (
      servicesRaw: any,
      ratesRaw: any,
      metaRaw: any,
      isCancelled: () => boolean,
    ) => {
      if (isCancelled()) return;

      const rawServiceArr = Array.isArray(servicesRaw)
        ? servicesRaw
        : servicesRaw?.services || [];
      const rawRateArr = Array.isArray(ratesRaw) ? ratesRaw : ratesRaw?.rates || [];
      const rawCatArr = Array.isArray(metaRaw?.categories) ? metaRaw.categories : [];
      const rawGarmentTypeArr = Array.isArray(metaRaw?.garmentTypes)
        ? metaRaw.garmentTypes
        : [];

      const catIdToName = new Map<string, string>(
        rawCatArr.map((c: any) => [String(c?.id || ''), String(c?.name || '').trim()]),
      );
      const nextCatTeMap: Record<string, string> = {};
      for (const c of rawCatArr) {
        const cn = String(c?.name || '').trim();
        const cte = String(c?.nameTe || '').trim();
        if (cn && cte) nextCatTeMap[cn.toLowerCase()] = cte;
      }

      const activeServiceKeys = new Set<string>();
      const svcList: EnabledStoreService[] = [];
      const seenSvc = new Set<string>();

      for (const svc of rawServiceArr) {
        const sName = String(svc?.name || svc?.serviceType || '').trim();
        if (!sName) continue;
        if (isServiceActiveFlag(svc)) {
          const key = sName.toLowerCase();
          activeServiceKeys.add(key);
          if (!seenSvc.has(key)) {
            seenSvc.add(key);
            svcList.push({
              id: String(svc?.id || `svc-${svcList.length}`),
              name: sName,
              nameTe: svc?.nameTe ? String(svc.nameTe) : null,
            });
          }
        }
      }

      const allRates: CatalogRateEntry[] = rawRateArr
        .map((r: any) => {
          const catN = String(
            r.categoryName || catIdToName.get(String(r.categoryId || '')) || 'General',
          ).trim();
          if (catN && r.categoryNameTe) {
            nextCatTeMap[catN.toLowerCase()] = String(r.categoryNameTe);
          }
          const pUnit: 'PIECE' | 'KG' =
            String(r.pricingUnit || '').toUpperCase() === 'KG' ? 'KG' : 'PIECE';
          return {
            id: String(r.id),
            categoryId: String(r.categoryId || ''),
            categoryName: catN,
            categoryNameTe: r.categoryNameTe ? String(r.categoryNameTe) : null,
            garmentTypeId: String(r.garmentTypeId || ''),
            garmentTypeName: String(r.garmentTypeName || r.garmentName || '').trim(),
            garmentTypeNameTe: r.garmentTypeNameTe ? String(r.garmentTypeNameTe) : null,
            garmentSlug: r.garmentSlug ? String(r.garmentSlug) : null,
            imageUrl: r.imageUrl ? String(r.imageUrl) : null,
            isPopular: Boolean(r.isPopular),
            isGarmentEnabled: r.isGarmentEnabled !== undefined ? Boolean(r.isGarmentEnabled) : true,
            defaultTurnaroundDays: Number(r.defaultTurnaroundDays ?? 2),
            serviceId: String(r.serviceId || ''),
            serviceName: String(r.serviceName || '').trim(),
            serviceNameTe: r.serviceNameTe ? String(r.serviceNameTe) : null,
            pricingUnit: pUnit,
            minWeightKg:
              r.minWeightKg !== undefined && r.minWeightKg !== null ? Number(r.minWeightKg) : null,
            basePrice: Math.max(0, Number(r.basePrice ?? 0)),
            isVisibleInPos: r.isVisibleInPos !== false && r.isActive !== false,
          };
        })
        .filter((r: CatalogRateEntry) => Boolean(r.garmentTypeName && r.serviceName));

      const visibleActiveRates = allRates.filter(
        (r) => r.isVisibleInPos && activeServiceKeys.has(r.serviceName.toLowerCase()),
      );

      const garmentSeedMap = new Map<string, GarmentSeed>();
      for (const gt of rawGarmentTypeArr) {
        if (gt?.isActive === false || gt?.isEnabled === false) continue;
        const gName = String(gt?.name || '').trim();
        if (!gName) continue;
        const cName =
          catIdToName.get(String(gt?.categoryId || '')) ||
          String(gt?.category?.name || 'General').trim();
        const key = `${cName.toLowerCase()}::${gName.toLowerCase()}`;
        const rawImg = String(gt?.imageUrl || gt?.iconUrl || '').trim();
        const imgUrl = resolveGarmentImageUrl(
          gName,
          rawImg,
          gt?.slug ? String(gt.slug) : null,
        );
        if (!garmentSeedMap.has(key)) {
          garmentSeedMap.set(key, {
            key,
            garmentName: gName,
            garmentNameTe: gt?.nameTe ? String(gt.nameTe) : null,
            garmentSlug: gt?.slug ? String(gt.slug) : null,
            categoryName: cName,
            categoryNameTe: nextCatTeMap[cName.toLowerCase()] || null,
            defaultTurnaroundDays: Number(gt?.defaultTurnaroundDays ?? 2),
            isPopular: Boolean(gt?.isPopular),
            isGarmentEnabled: gt?.isEnabled !== undefined ? Boolean(gt.isEnabled) : true,
            imageUrl: imgUrl,
          });
        }
      }

      for (const r of allRates) {
        if (r.isGarmentEnabled === false) continue;
        const key = `${r.categoryName.toLowerCase()}::${r.garmentTypeName.toLowerCase()}`;
        if (!garmentSeedMap.has(key)) {
          garmentSeedMap.set(key, {
            key,
            garmentName: r.garmentTypeName,
            garmentNameTe: r.garmentTypeNameTe || null,
            garmentSlug: r.garmentSlug || null,
            categoryName: r.categoryName,
            categoryNameTe: r.categoryNameTe || null,
            defaultTurnaroundDays: r.defaultTurnaroundDays || 2,
            isPopular: Boolean(r.isPopular),
            isGarmentEnabled: true,
            imageUrl: resolveGarmentImageUrl(r.garmentTypeName, r.imageUrl, r.garmentSlug),
          });
        }
      }

      const apiCatNames: string[] = rawCatArr
        .filter((c: any) => c?.isActive !== false)
        .map((c: any) => String(c?.name || '').trim())
        .filter(Boolean);
      const derivedCatNames = Array.from(garmentSeedMap.values()).map((g) => g.categoryName);
      const uniqueCats = Array.from(new Set([...apiCatNames, ...derivedCatNames]));

      setCategoryTeMap(nextCatTeMap);
      setRates(visibleActiveRates);
      setEnabledServices(svcList);
      setCatalogGarmentsSeed(Array.from(garmentSeedMap.values()));
      setCategories(['Popular', 'All', 'Recent', ...uniqueCats]);

      const firstKgRate = visibleActiveRates.find((r) => r.pricingUnit === 'KG');
      if (firstKgRate) {
        setKgRateId((prev) => prev || firstKgRate.id);
      }
    },
    [],
  );

  const syncCatalog = useCallback(
    async (isCancelled: () => boolean) => {
      setBackgroundSyncing(true);
      try {
        const [servicesRaw, ratesRaw, metaRaw] = await Promise.all([
          apiFetch('/api/v1/store/services-catalog'),
          apiFetch('/api/v1/store/rates'),
          apiFetch('/api/v1/store/catalog-meta'),
        ]);
        applyCatalogSections(servicesRaw, ratesRaw, metaRaw, isCancelled);
      } catch {
        try {
          const fallback = await apiFetch('/api/v1/store/catalog-hierarchy');
          if (!fallback) return;
          applyCatalogSections(fallback.services, fallback.rates, fallback, isCancelled);
        } catch {
          if (isCancelled()) return;
          setRates([]);
          setEnabledServices([]);
          setCatalogGarmentsSeed([]);
          setCategories(['Popular']);
        }
      } finally {
        if (!isCancelled()) setBackgroundSyncing(false);
      }
    },
    [applyCatalogSections],
  );

  const loadDeliverySlots = useCallback(async () => {
    try {
      const res = await apiFetch('/api/v1/orders/delivery-slots?days=21');
      if (Array.isArray(res?.slots)) {
        setDeliverySlots(res.slots);
        setSlotLimits({
          totalLimit: Number(res.totalLimit || 0),
          expressLimit: Number(res.expressLimit || 0),
        });
      }
    } catch {
      // Non-blocking fallback
    }
  }, []);

  useEffect(() => {
    if (!isActive) return;
    let cancelled = false;
    void syncCatalog(() => cancelled);
    void loadDeliverySlots();
    return () => {
      cancelled = true;
    };
  }, [isActive, syncCatalog, loadDeliverySlots]);

  const kgCatalogRates = useMemo(
    () => rates.filter((r) => r.pricingUnit === 'KG'),
    [rates],
  );

  const rateLookup = useMemo(() => {
    const map = new Map<string, CatalogRateEntry>();
    for (const r of rates) {
      const gKey = `${r.categoryName.toLowerCase()}::${r.garmentTypeName.toLowerCase()}`;
      map.set(`${gKey}::${r.serviceName.toLowerCase()}`, r);
    }
    return map;
  }, [rates]);

  const computeBundleRateAndPrice = useCallback(
    (garmentKey: string, serviceNames: string[]): { rateId: string; unitPrice: number } | null => {
      const cleanNames = joinServiceNames(serviceNames)
        .split(' + ')
        .map((s) => s.trim())
        .filter(Boolean);
      if (cleanNames.length === 0) return null;

      let totalUnit = 0;
      let firstRateId = '';
      for (const sName of cleanNames) {
        const mapped = rateLookup.get(`${garmentKey}::${sName.toLowerCase()}`);
        if (!mapped) return null;
        if (!firstRateId) firstRateId = mapped.id;
        totalUnit += toWholeAmount(mapped.basePrice);
      }
      return { rateId: firstRateId, unitPrice: toWholeAmount(totalUnit) };
    },
    [rateLookup],
  );

  const garmentOptions = useMemo<GarmentOption[]>(() => {
    return catalogGarmentsSeed.map((seed) => {
      const ratesByService = new Map<string, CatalogRateEntry>();
      for (const r of rates) {
        const rKey = `${r.categoryName.toLowerCase()}::${r.garmentTypeName.toLowerCase()}`;
        if (rKey === seed.key) {
          ratesByService.set(r.serviceName.toLowerCase(), r);
        }
      }
      return {
        ...seed,
        ratesByService,
      };
    });
  }, [catalogGarmentsSeed, rates]);

  const recentOrderIndex = useMemo(() => {
    const idx = new Map<string, number>();
    recentGarmentKeys.forEach((k, i) => idx.set(k, i));
    return idx;
  }, [recentGarmentKeys]);

  const filteredGarments = useMemo(() => {
    const q = garmentSearch.trim().toLowerCase();
    const list = garmentOptions.filter((g) => {
      if (g.isGarmentEnabled === false) return false;
      const searchOk =
        !q ||
        g.garmentName.toLowerCase().includes(q) ||
        (g.garmentNameTe || '').toLowerCase().includes(q) ||
        g.categoryName.toLowerCase().includes(q) ||
        (g.categoryNameTe || '').toLowerCase().includes(q);
      if (!searchOk) return false;
      if (q) return true;
      if (selectedCategory === 'All') return true;
      if (selectedCategory === 'Popular') {
        const hasAnyPopular = garmentOptions.some((o) => o.isPopular);
        return hasAnyPopular ? Boolean(g.isPopular) : true;
      }
      if (selectedCategory === 'Recent') return recentOrderIndex.has(g.key);
      return g.categoryName.toLowerCase() === selectedCategory.toLowerCase();
    });

    if (selectedCategory === 'Recent' && !q) {
      return [...list].sort(
        (a, b) => (recentOrderIndex.get(a.key) ?? 999) - (recentOrderIndex.get(b.key) ?? 999),
      );
    }
    return list;
  }, [garmentOptions, selectedCategory, garmentSearch, recentOrderIndex]);

  useEffect(() => {
    setVisibleTileLimit(36);
  }, [selectedCategory, garmentSearch]);

  const visibleFilteredGarments = useMemo(
    () => filteredGarments.slice(0, visibleTileLimit),
    [filteredGarments, visibleTileLimit],
  );

  const garmentCartCountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of cart) {
      if (item.quantity > 0) {
        map.set(item.garmentKey, (map.get(item.garmentKey) || 0) + item.quantity);
      }
    }
    return map;
  }, [cart]);

  const garmentTotalRowsMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of cart) {
      map.set(item.garmentKey, (map.get(item.garmentKey) || 0) + 1);
    }
    return map;
  }, [cart]);

  const activeCartLine = useMemo(() => {
    if (cart.length === 0) return null;
    if (activeLineKey) {
      const found = cart.find((c) => c.lineKey === activeLineKey);
      if (found) return found;
    }
    if (selectedGarmentKey) {
      return (
        cart.find((c) => c.garmentKey === selectedGarmentKey && !c.rateId) ||
        cart.find((c) => c.garmentKey === selectedGarmentKey) ||
        null
      );
    }
    return null;
  }, [cart, activeLineKey, selectedGarmentKey]);

  const selectedGarment = useMemo(() => {
    if (!selectedGarmentKey) return null;
    if ((garmentCartCountMap.get(selectedGarmentKey) || 0) <= 0) return null;
    return garmentOptions.find((g) => g.key === selectedGarmentKey) || null;
  }, [garmentOptions, selectedGarmentKey, garmentCartCountMap]);

  const filteredEnabledServices = useMemo(() => {
    const q = serviceSearch.trim().toLowerCase();
    return enabledServices.filter((s) => {
      const searchOk =
        !q ||
        s.name.toLowerCase().includes(q) ||
        (s.nameTe || '').toLowerCase().includes(q);
      if (!searchOk) return false;
      if (!selectedGarment) return true;
      return Boolean(rateLookup.get(`${selectedGarment.key}::${s.name.toLowerCase()}`));
    });
  }, [enabledServices, serviceSearch, selectedGarment, rateLookup]);

  const unmappedServicesForSelected = useMemo(() => {
    if (!selectedGarment || backgroundSyncing) return [];
    return filteredEnabledServices.filter(
      (svc) => !rateLookup.get(`${selectedGarment.key}::${svc.name.toLowerCase()}`),
    );
  }, [selectedGarment, backgroundSyncing, filteredEnabledServices, rateLookup]);

  const handleAddKgItem = () => {
    const weight = roundWeight2(kgWeightInput);
    const rate = Math.max(0, Number(kgRatePerKg || 0));
    const minWt = Math.max(0, roundWeight2(kgMinWeight || 0));
    const pcs = Math.max(1, Math.round(Number(kgPiecesInput || 1)));

    if (weight <= 0) {
      showToast('Enter weight greater than 0 kg.');
      return;
    }
    if (rate <= 0) {
      showToast('Enter rate (₹ / kg) greater than 0.');
      return;
    }
    const chosenService = kgServiceName.trim() || 'Wash & Fold';

    const fallbackRateId = kgRateId || kgCatalogRates[0]?.id || rates[0]?.id || '';
    if (!fallbackRateId) {
      showToast('No catalog rate available to link KG item.');
      return;
    }

    const newLine: KgLineItem = {
      lineKey: `kg::${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      rateId: fallbackRateId,
      label: kgLabel.trim() || chosenService,
      serviceName: chosenService,
      ratePerKg: rate,
      minWeightKg: minWt,
      weightKg: weight,
      piecesInBag: pcs,
      ...(kgNoteInput.trim() ? { note: kgNoteInput.trim() } : {}),
    };

    setKgItems((prev) => [...prev, newLine]);
    setKgWeightInput('');
    setKgPiecesInput('');
    setKgNoteInput('');
    showToast(`Added ${formatKgLabel(weight)} (${pcs} pcs) to bill.`);
  };

  const handleRemoveKgItem = (lineKey: string) => {
    setKgItems((prev) => prev.filter((item) => item.lineKey !== lineKey));
  };

  useEffect(() => {
    const digits = customerPhone.replace(/\D/g, '');
    if (digits.length < 4) {
      setCustomerSuggestions([]);
    } else {
      let active = true;
      const timer = setTimeout(() => {
        apiFetch(`/api/v1/orders/customers/search?q=${encodeURIComponent(digits)}`)
          .then((res) => {
            if (!active) return;
            const list = Array.isArray(res) ? res : [];
            setCustomerSuggestions(list);
            const exact = list.find(
              (c: any) => String(c.phone || '').replace(/\D/g, '') === digits,
            );
            if (exact && !customerName.trim()) {
              setCustomerName(exact.name || '');
            }
          })
          .catch(() => {
            if (active) setCustomerSuggestions([]);
          });
      }, 220);

      return () => {
        active = false;
        clearTimeout(timer);
      };
    }
  }, [customerPhone, customerName]);

  useEffect(() => {
    const digits = customerPhone.replace(/\D/g, '');
    if (digits.length < 10) {
      setLookupMatch({ found: false, customerId: null, stats: null });
      setLookupLoading(false);
      return;
    }

    let cancelled = false;
    setLookupLoading(true);
    const t = setTimeout(() => {
      apiFetch(`/api/v1/orders/customers/lookup?phone=${encodeURIComponent(digits.slice(-10))}`)
        .then((res) => {
          if (cancelled) return;
          if (res?.found && res?.customer) {
            setLookupMatch({
              found: true,
              customerId: res.customer.id,
              stats: res.stats || null,
            });
            if (res.customer.name) {
              setCustomerName((prev) => (prev.trim() ? prev : res.customer.name));
            }
          } else {
            setLookupMatch({ found: false, customerId: null, stats: null });
          }
        })
        .catch(() => {
          if (!cancelled) setLookupMatch({ found: false, customerId: null, stats: null });
        })
        .finally(() => {
          if (!cancelled) setLookupLoading(false);
        });
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [customerPhone]);

  const addGarmentUnitToCart = (garment: GarmentOption) => {
    const validMappedSvcs = enabledServices.filter((svc) =>
      Boolean(rateLookup.get(`${garment.key}::${svc.name.toLowerCase()}`)),
    );
    if (validMappedSvcs.length === 0) {
      showToast(`No active service price configured for ${garment.garmentName}.`);
      return;
    }

    const singleAutoRate =
      validMappedSvcs.length === 1
        ? rateLookup.get(`${garment.key}::${validMappedSvcs[0].name.toLowerCase()}`)
        : undefined;
    const defaultServiceName = singleAutoRate ? validMappedSvcs[0].name : '';
    const defaultRateId = singleAutoRate ? singleAutoRate.id : '';
    const defaultUnitPrice = singleAutoRate ? toWholeAmount(singleAutoRate.basePrice) : 0;

    let focusKey = '';
    setCart((prev) => {
      const matchingIdx = prev.findIndex(
        (c) =>
          c.garmentKey === garment.key &&
          String(c.serviceName || '').toLowerCase() === defaultServiceName.toLowerCase() &&
          !String(c.note || '').trim() &&
          !String(c.photoUrl || '').trim(),
      );

      if (matchingIdx !== -1) {
        const target = prev[matchingIdx];
        focusKey = target.lineKey;
        return prev.map((item, idx) =>
          idx === matchingIdx ? { ...item, quantity: item.quantity + 1 } : item,
        );
      }

      const anyExistingIdx = prev.findIndex(
        (c) =>
          c.garmentKey === garment.key &&
          !String(c.note || '').trim() &&
          !String(c.photoUrl || '').trim(),
      );
      if (anyExistingIdx !== -1) {
        const target = prev[anyExistingIdx];
        focusKey = target.lineKey;
        return prev.map((item, idx) =>
          idx === anyExistingIdx ? { ...item, quantity: item.quantity + 1 } : item,
        );
      }

      const newLineKey = `${garment.key}::${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      focusKey = newLineKey;
      const newItem: CartLineItem = {
        lineKey: newLineKey,
        rateId: defaultRateId,
        garmentKey: garment.key,
        garmentName: garment.garmentName,
        categoryName: garment.categoryName,
        serviceName: defaultServiceName,
        unitPrice: defaultUnitPrice,
        quantity: 1,
      };
      return [...prev, newItem];
    });

    if (focusKey) setActiveLineKey(focusKey);
    setSelectedGarmentKey(garment.key);
  };

  const handleSplitSinglePiece = (item: CartLineItem) => {
    if (item.quantity <= 1) return;
    const newLineKey = `${item.garmentKey}::${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    setCart((prev) =>
      prev.flatMap((row) => {
        if (row.lineKey !== item.lineKey) return [row];
        return [
          { ...row, quantity: row.quantity - 1 },
          {
            ...row,
            lineKey: newLineKey,
            quantity: 1,
          },
        ];
      }),
    );
    setSelectedGarmentKey(item.garmentKey);
    setActiveLineKey(newLineKey);
  };

  const handleTileTapIncrement = (garment: GarmentOption) => {
    recordRecentGarment(garment.key);
    const currentCount = garmentCartCountMap.get(garment.key) || 0;
    if (currentCount === 0) {
      addGarmentUnitToCart(garment);
      return;
    }
    setSelectedGarmentKey(garment.key);
    const preferred =
      cart.find((c) => c.garmentKey === garment.key && !c.rateId) ||
      [...cart].reverse().find((c) => c.garmentKey === garment.key);
    if (preferred) setActiveLineKey(preferred.lineKey);
  };

  const handlePlusQty = (garment: GarmentOption) => {
    recordRecentGarment(garment.key);
    addGarmentUnitToCart(garment);
  };

  const handleMinusQty = (garment: GarmentOption) => {
    setCart((prev) => {
      const lastIdx = (() => {
        for (let i = prev.length - 1; i >= 0; i--) {
          if (prev[i].garmentKey === garment.key) return i;
        }
        return -1;
      })();
      if (lastIdx === -1) return prev;

      const target = prev[lastIdx];
      let next: CartLineItem[];
      if (target.quantity > 1) {
        next = prev.map((item, idx) =>
          idx === lastIdx ? { ...item, quantity: item.quantity - 1 } : item,
        );
      } else {
        next = prev.filter((_, idx) => idx !== lastIdx);
      }

      const remainingForGarment = next.filter((c) => c.garmentKey === garment.key);
      if (remainingForGarment.length === 0) {
        if (selectedGarmentKey === garment.key) setSelectedGarmentKey(null);
        if (activeLineKey === target.lineKey) setActiveLineKey(null);
      } else if (activeLineKey === target.lineKey) {
        const nextFocus =
          remainingForGarment.find((c) => !c.rateId) ||
          remainingForGarment[remainingForGarment.length - 1];
        setActiveLineKey(nextFocus.lineKey);
      }
      return next;
    });
  };

  const handleToggleService = (svc: EnabledStoreService) => {
    if (!selectedGarment) {
      showToast('Please select a garment first.');
      return;
    }

    const mappedRate = rateLookup.get(
      `${selectedGarment.key}::${svc.name.toLowerCase()}`,
    );
    if (!mappedRate) {
      showToast(`Price not available for ${selectedGarment.garmentName} (${svc.name}).`);
      return;
    }

    const targetLine =
      (activeCartLine && activeCartLine.garmentKey === selectedGarment.key
        ? activeCartLine
        : null) ||
      cart.find((c) => c.garmentKey === selectedGarment.key && !c.rateId) ||
      cart[cart.findIndex((c) => c.garmentKey === selectedGarment.key)];

    if (!targetLine) {
      const newLineKey = `${selectedGarment.key}::${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      setCart((prev) => [
        ...prev,
        {
          lineKey: newLineKey,
          rateId: mappedRate.id,
          garmentKey: selectedGarment.key,
          garmentName: selectedGarment.garmentName,
          categoryName: selectedGarment.categoryName,
          serviceName: svc.name,
          unitPrice: toWholeAmount(mappedRate.basePrice),
          quantity: 1,
          ...(itemNoteDraft.trim() ? { note: itemNoteDraft.trim() } : {}),
          ...(canAttachConditionPhotos && itemPhotoDraft.trim()
            ? { photoUrl: itemPhotoDraft.trim() }
            : {}),
        },
      ]);
      setActiveLineKey(newLineKey);
      return;
    }

    const currentServices = splitServiceNames(targetLine.serviceName);
    const existsIdx = currentServices.findIndex(
      (s) => s.toLowerCase() === svc.name.toLowerCase(),
    );

    let nextServices: string[];
    if (existsIdx !== -1) {
      nextServices = currentServices.filter((_, i) => i !== existsIdx);
    } else {
      nextServices = [...currentServices, svc.name];
    }

    if (nextServices.length === 0) {
      setCart((prev) =>
        prev.map((row) =>
          row.lineKey === targetLine.lineKey
            ? { ...row, rateId: '', serviceName: '', unitPrice: 0 }
            : row,
        ),
      );
      setActiveLineKey(targetLine.lineKey);
      return;
    }

    const bundle = computeBundleRateAndPrice(selectedGarment.key, nextServices);
    if (!bundle) {
      showToast(`Price not available for ${selectedGarment.garmentName} (${svc.name}).`);
      return;
    }

    const mergedLabel = joinServiceNames(nextServices);

    setCart((prev) => {
      const duplicateIdx = prev.findIndex(
        (row) =>
          row.lineKey !== targetLine.lineKey &&
          row.garmentKey === targetLine.garmentKey &&
          row.serviceName.toLowerCase() === mergedLabel.toLowerCase() &&
          String(row.note || '').trim() === String(targetLine.note || '').trim() &&
          String(row.photoUrl || '').trim() === String(targetLine.photoUrl || '').trim(),
      );

      if (duplicateIdx !== -1) {
        const dupLine = prev[duplicateIdx];
        setActiveLineKey(dupLine.lineKey);
        return prev
          .filter((row) => row.lineKey !== targetLine.lineKey)
          .map((row) =>
            row.lineKey === dupLine.lineKey
              ? { ...row, quantity: row.quantity + targetLine.quantity }
              : row,
          );
      }

      setActiveLineKey(targetLine.lineKey);
      return prev.map((row) =>
        row.lineKey === targetLine.lineKey
          ? {
              ...row,
              rateId: bundle.rateId,
              serviceName: mergedLabel,
              unitPrice: bundle.unitPrice,
            }
          : row,
      );
    });
  };

  const handleCartItemQtyDelta = (lineKey: string, delta: number) => {
    setCart((prev) => {
      const next: CartLineItem[] = [];
      let removedGarmentKey: string | null = null;
      for (const item of prev) {
        if (item.lineKey !== lineKey) {
          next.push(item);
          continue;
        }
        const updatedQty = Math.max(0, item.quantity + delta);
        if (updatedQty > 0) {
          next.push({ ...item, quantity: updatedQty });
        } else {
          removedGarmentKey = item.garmentKey;
        }
      }
      if (removedGarmentKey && !next.some((r) => r.garmentKey === removedGarmentKey)) {
        if (selectedGarmentKey === removedGarmentKey) setSelectedGarmentKey(null);
      }
      if (activeLineKey === lineKey && !next.some((r) => r.lineKey === lineKey)) {
        const fallback = next.find((r) => !r.rateId) || next[next.length - 1] || null;
        setActiveLineKey(fallback ? fallback.lineKey : null);
      }
      return next;
    });
  };

  const handleRemoveCartItem = (lineKey: string) => {
    const target = cart.find((item) => item.lineKey === lineKey);
    const remaining = cart.filter((item) => item.lineKey !== lineKey);
    setCart(remaining);

    if (target) {
      const stillHasGarment = remaining.some((r) => r.garmentKey === target.garmentKey);
      if (!stillHasGarment && selectedGarmentKey === target.garmentKey) {
        setSelectedGarmentKey(null);
      }
    }
    if (activeLineKey === lineKey) {
      const fallback = remaining.find((r) => !r.rateId) || remaining[remaining.length - 1] || null;
      setActiveLineKey(fallback ? fallback.lineKey : null);
    }
  };

  const handleUploadPhotoFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadingPhoto(true);
    try {
      const uploaded: OrderPhotoProof[] = [];
      for (const file of Array.from(files).slice(0, 4)) {
        const dataUrl = await compressImageToDataUrl(file);
        const res = await apiFetch('/api/v1/orders/upload-photo', {
          method: 'POST',
          body: JSON.stringify({ dataUrl, fileName: file.name }),
        });
        if (res?.url) {
          uploaded.push({
            url: res.url,
            ...(itemNoteDraft.trim() ? { note: itemNoteDraft.trim() } : {}),
          });
        }
      }
      if (uploaded.length > 0) {
        setOrderPhotos((prev) => [...prev, ...uploaded].slice(0, 8));
        setCart((prev) => {
          if (prev.length === 0) return prev;
          const updated = [...prev];
          const targetIdx = activeCartLine
            ? updated.findIndex((c) => c.lineKey === activeCartLine.lineKey)
            : updated.length - 1;
          const idx = targetIdx !== -1 ? targetIdx : updated.length - 1;
          if (!updated[idx].photoUrl) {
            updated[idx] = { ...updated[idx], photoUrl: uploaded[0].url };
          }
          return updated;
        });
        showToast(`Uploaded ${uploaded.length} garment photo(s).`);
      }
    } catch (err: any) {
      showToast(err?.message || 'Could not upload photo.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const applyNoteToLastItem = () => {
    const cleanNote = itemNoteDraft.trim();
    const cleanPhoto = canAttachConditionPhotos ? itemPhotoDraft.trim() : '';
    if (!cleanNote && !cleanPhoto) {
      setShowNoteDrawer(false);
      return;
    }
    if (cleanPhoto) {
      setOrderPhotos((prev) => {
        if (prev.some((p) => p.url === cleanPhoto)) return prev;
        return [...prev, { url: cleanPhoto, ...(cleanNote ? { note: cleanNote } : {}) }].slice(0, 8);
      });
      setItemPhotoDraft('');
    }
    const targetPhoto = cleanPhoto || orderPhotos[orderPhotos.length - 1]?.url || '';
    setCart((prev) => {
      if (prev.length === 0) return prev;
      const updated = [...prev];
      const targetIdx = activeCartLine
        ? updated.findIndex((c) => c.lineKey === activeCartLine.lineKey)
        : updated.length - 1;
      const idx = targetIdx !== -1 ? targetIdx : updated.length - 1;
      updated[idx] = {
        ...updated[idx],
        ...(cleanNote ? { note: cleanNote } : {}),
        ...(targetPhoto ? { photoUrl: targetPhoto } : {}),
      };
      return updated;
    });
    setShowNoteDrawer(false);
    showToast(
      cleanPhoto
        ? 'Note & photo attached to selected bill item.'
        : 'Note attached to selected bill item.',
    );
  };

  const expressFeeUnit = toWholeAmount(tenant?.expressFee ?? 40);
  const gstEnabled = Boolean(tenant?.gstEnabled);
  const gstRate = Math.max(0, Number(tenant?.gstRate ?? 18));
  const gstInclusive =
    tenant?.gstInclusive !== undefined ? Boolean(tenant.gstInclusive) : true;

  const totals = useMemo(() => {
    let pieceCount = 0;
    let kgPieceCount = 0;
    let totalWeightKg = 0;
    let pieceSubtotal = 0;
    let kgSubtotal = 0;

    for (const item of cart) {
      if (item.quantity <= 0) continue;
      const unitWhole = toWholeAmount(item.unitPrice);
      pieceCount += item.quantity;
      pieceSubtotal += unitWhole * item.quantity;
    }

    for (const kg of kgItems) {
      const billableKg = Math.max(roundWeight2(kg.weightKg), roundWeight2(kg.minWeightKg));
      if (billableKg <= 0) continue;
      kgPieceCount += Math.max(1, kg.piecesInBag);
      totalWeightKg = roundWeight2(totalWeightKg + billableKg);
      kgSubtotal = roundMoney2(kgSubtotal + billableKg * Number(kg.ratePerKg || 0));
    }

    const totalPieces = pieceCount + kgPieceCount;
    const itemsSubtotal = roundMoney2(pieceSubtotal + kgSubtotal);

    const expressSlabs = totalPieces > 0 ? Math.ceil(totalPieces / 10) : 0;
    const appliedExpressFee =
      expressDelivery && totalPieces > 0 ? toWholeAmount(expressSlabs * expressFeeUnit) : 0;
    const preTax = roundMoney2(itemsSubtotal + appliedExpressFee);

    let rawGstAmount = 0;
    let rawGrandTotal = preTax;

    if (gstEnabled && gstRate > 0 && preTax > 0) {
      if (gstInclusive) {
        rawGstAmount = preTax - preTax / (1 + gstRate / 100);
        rawGrandTotal = preTax;
      } else {
        rawGstAmount = (preTax * gstRate) / 100;
        rawGrandTotal = preTax + rawGstAmount;
      }
    }

    const gstAmount = toWholeAmount(rawGstAmount);
    const grandTotal = toWholeAmount(rawGrandTotal);
    const advancePaid = Math.min(grandTotal, toWholeAmount(advancePaidRaw));
    const balanceDue = Math.max(0, grandTotal - advancePaid);

    return {
      totalPieces,
      pieceCount,
      kgPieceCount,
      totalWeightKg,
      pieceSubtotal,
      kgSubtotal,
      itemsSubtotal,
      appliedExpressFee,
      gstAmount,
      grandTotal,
      advancePaid,
      balanceDue,
    };
  }, [
    cart,
    kgItems,
    expressDelivery,
    expressFeeUnit,
    gstEnabled,
    gstRate,
    gstInclusive,
    advancePaidRaw,
  ]);

  const slotMap = useMemo(() => {
    const map = new Map<string, DeliverySlotInfo>();
    for (const slot of deliverySlots) {
      map.set(slot.date, slot);
    }
    return map;
  }, [deliverySlots]);

  const selectedDateSlot = slotMap.get(deliveryDate);
  const selectedDateBlocked = Boolean(
    selectedDateSlot &&
      (selectedDateSlot.isFull || (expressDelivery && selectedDateSlot.isExpressFull)),
  );

  const handleDeliveryPreset = (days: 0 | 1 | 2 | 3) => {
    setDeliveryPreset(days);
    setDeliveryDate(addDaysIsoDate(days));
  };

  const handleToggleExpress = () => {
    setExpressDelivery((prev) => {
      const next = !prev;
      if (next) {
        const twoDaysIso = addDaysIsoDate(2);
        const twoDaysSlot = slotMap.get(twoDaysIso);
        if (!twoDaysSlot || !twoDaysSlot.isExpressFull) {
          setDeliveryPreset(2);
          setDeliveryDate(twoDaysIso);
        }
      } else if (deliveryPreset === 2) {
        setDeliveryPreset(3);
        setDeliveryDate(addDaysIsoDate(3));
      }
      return next;
    });
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const cleanPhone = customerPhone.replace(/\D/g, '');
    const cleanName = customerName.trim();
    const validItems = cart.filter((item) => item.quantity > 0);
    const validKgItems = kgItems.filter((item) => roundWeight2(item.weightKg) > 0);

    if (cleanPhone.length < 10) {
      alert('Please enter a valid 10-digit customer mobile number.');
      return;
    }
    if (!cleanName) {
      alert('Please enter customer name.');
      return;
    }
    if (validItems.length === 0 && validKgItems.length === 0) {
      alert('Select a garment and at least one service to add items to the bill.');
      return;
    }
    const missingSvc = validItems.find((item) => !item.rateId || !item.serviceName);
    if (missingSvc) {
      setActiveLineKey(missingSvc.lineKey);
      setSelectedGarmentKey(missingSvc.garmentKey);
      alert(`Please select at least one service for ${missingSvc.garmentName}.`);
      return;
    }
    if (selectedDateBlocked) {
      alert(
        expressDelivery && selectedDateSlot?.isExpressFull && !selectedDateSlot?.isFull
          ? `Express slots for ${deliveryDate} are full. Please choose another date or turn off Express Priority.`
          : `All delivery slots for ${deliveryDate} are full. Please choose another date.`,
      );
      return;
    }

    const normalizedPhone = cleanPhone.slice(-10);
    const pendingNote = itemNoteDraft.trim();
    const pendingPhotoUrl = itemPhotoDraft.trim();

    const effectiveItems = validItems.map((item, idx) => {
      const isLast = idx === validItems.length - 1;
      const note = item.note || (isLast && pendingNote ? pendingNote : undefined);
      const photoUrl =
        item.photoUrl ||
        (isLast && (pendingPhotoUrl || orderPhotos[0]?.url)) ||
        undefined;
      return {
        ...item,
        unitPrice: toWholeAmount(item.unitPrice),
        ...(note ? { note } : {}),
        ...(photoUrl ? { photoUrl } : {}),
      };
    });

    const combinedPhotos: OrderPhotoProof[] = [...orderPhotos];
    if (pendingPhotoUrl && !combinedPhotos.some((p) => p.url === pendingPhotoUrl)) {
      combinedPhotos.push({
        url: pendingPhotoUrl,
        ...(pendingNote ? { note: pendingNote } : {}),
      });
    }
    for (const item of effectiveItems) {
      if (item.photoUrl && !combinedPhotos.some((p) => p.url === item.photoUrl)) {
        combinedPhotos.push({
          url: item.photoUrl,
          ...(item.note ? { note: item.note } : {}),
        });
      }
    }

    const snapshot: CreatedOrderSlipSnapshot = {
      order: null,
      customerName: cleanName,
      customerPhone: normalizedPhone,
      deliveryDate,
      expressDelivery,
      advancePaid: totals.advancePaid,
      advanceMode,
      items: effectiveItems,
      kgItems: validKgItems,
      totalPieces: totals.totalPieces,
      totalWeightKg: totals.totalWeightKg,
      itemsSubtotal: totals.itemsSubtotal,
      expressFee: totals.appliedExpressFee,
      gstAmount: totals.gstAmount,
      grandTotal: totals.grandTotal,
      balanceDue: totals.balanceDue,
      garmentPhotos: combinedPhotos,
    };

    setSubmitting(true);
    try {
      const payloadItems = [
        ...effectiveItems.map((item) => ({
          serviceId: item.rateId,
          pricingUnit: 'PIECE' as const,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          itemNotes: [
            `${item.garmentName} · ${item.serviceName}`,
            item.note ? item.note : '',
          ]
            .filter(Boolean)
            .join(' — '),
          ...(canAttachConditionPhotos && item.photoUrl
            ? { damagePhotoUrl: item.photoUrl }
            : {}),
        })),
        ...validKgItems.map((kg) => ({
          serviceId: kg.rateId,
          pricingUnit: 'KG' as const,
          quantity: Math.max(1, kg.piecesInBag),
          weightKg: roundWeight2(kg.weightKg),
          unitPrice: Number(kg.ratePerKg || 0),
          itemNotes: [
            `${kg.label} (${formatKgLabel(kg.weightKg)}, ${kg.piecesInBag} pcs)`,
            kg.note ? kg.note : '',
          ]
            .filter(Boolean)
            .join(' — '),
        })),
      ];

      const payload = {
        customerPhone: normalizedPhone,
        customerName: cleanName,
        expectedDeliveryAt: deliveryDate
          ? new Date(`${deliveryDate}T18:00:00+05:30`).toISOString()
          : undefined,
        advancePaid: totals.advancePaid,
        advanceMode,
        expressDelivery,
        expressFee: totals.appliedExpressFee,
        ...(combinedPhotos.length > 0 ? { garmentPhotos: combinedPhotos } : {}),
        items: payloadItems,
      };

      const isUpdatingPickup = Boolean(editingPickupOrder);
      const rawCreated = isUpdatingPickup
        ? await apiFetch(
            `/api/v1/dispatch/orders/${encodeURIComponent(editingPickupOrder!.id)}/items`,
            {
              method: 'PATCH',
              body: JSON.stringify(payload),
            },
          )
        : await apiFetch('/api/v1/orders', {
            method: 'POST',
            body: JSON.stringify(payload),
          });

      const createdOrder = rawCreated?.order ?? rawCreated?.data ?? rawCreated;

      setLastCreatedOrder(createdOrder);
      setOrderSlip({
        ...snapshot,
        order: createdOrder,
      });

      setEditingPickupOrder(null);
      setPickupLoadError(null);
      hydratedPickupItemsForIdRef.current = null;
      setCart([]);
      setKgItems([]);
      toggleKgSection(false);
      setSelectedGarmentKey(null);
      setActiveLineKey(null);
      setCustomerPhone('');
      setCustomerName('');
      setCustomerSuggestions([]);
      setLookupMatch({ found: false, customerId: null, stats: null });
      setHistoryDrawerOpen(false);
      setAdvancePaidRaw('');
      setExpressDelivery(false);
      setItemNoteDraft('');
      setItemPhotoDraft('');
      setOrderPhotos([]);
      setDeliveryPreset(3);
      setDeliveryDate(addDaysIsoDate(3));
      if (isUpdatingPickup) {
        onClearPickupOrderId?.();
      }
      void loadDeliverySlots();

      showToast(
        isUpdatingPickup
          ? `Pickup order ${createdOrder?.orderNumber || editingPickupOrder?.orderNumber || ''} updated & bill sent on WhatsApp!`
          : `Order ${createdOrder?.orderNumber || ''} created!`,
      );
      onOrderCreated?.(createdOrder);
    } catch (err: any) {
      alert(
        err?.message ||
          (editingPickupOrder
            ? 'Could not update pickup order bill. Please check mapped rates and try again.'
            : 'Could not create order. Please check mapped rates and try again.'),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCloseSlipStayOnPos = () => {
    setOrderSlip(null);
    setMobilePane('catalog');
  };

  const handleGoToOrdersFromSlip = () => {
    setOrderSlip(null);
    onOrderCreatedRedirect?.();
  };

  const activeLineServiceSet = useMemo(() => {
    const set = new Set<string>();
    if (!activeCartLine || !selectedGarment || activeCartLine.garmentKey !== selectedGarment.key) {
      return set;
    }
    for (const s of splitServiceNames(activeCartLine.serviceName)) {
      set.add(s.toLowerCase());
    }
    return set;
  }, [activeCartLine, selectedGarment]);

  const hasAnyBillItems = cart.length > 0 || kgItems.length > 0;

  return (
    <div className="max-w-[1440px] mx-auto px-3 sm:px-7 py-3 sm:py-5 pb-20 lg:pb-5 space-y-3 sm:space-y-4 overflow-x-clip lg:h-[calc(100dvh-4.25rem)] lg:overflow-hidden lg:flex lg:flex-col">
      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white text-xs font-semibold px-4 py-3 rounded-2xl shadow-xl flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      <CustomerHistoryDrawer
        open={historyDrawerOpen}
        customerId={lookupMatch.customerId}
        fallbackName={customerName}
        fallbackPhone={customerPhone}
        stats={lookupMatch.stats}
        onClose={() => setHistoryDrawerOpen(false)}
        onOpenOrderInRack={onOrderCreatedRedirect ? () => {
          setHistoryDrawerOpen(false);
          onOrderCreatedRedirect();
        } : undefined}
      />

      {orderSlip &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="order-slip-title"
            className="order-slip-portal fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-hidden overscroll-contain"
          >
            <div className="order-slip-card bg-white border border-slate-200 rounded-t-3xl sm:rounded-3xl max-w-lg w-full p-4 sm:p-6 pb-[max(1rem,env(safe-area-inset-bottom,0px))] shadow-2xl space-y-4 sm:space-y-5 max-h-[92dvh] overflow-y-auto overscroll-contain">
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
                    <ReceiptText className="w-5 h-5" />
                  </div>
                  <div>
                    <h3
                      id="order-slip-title"
                      className="text-base font-extrabold text-slate-900"
                    >
                      {tenant?.name ? `${tenant.name} — ${tr('Bill Receipt', lang)}` : tr('Order Details Slip', lang)}
                    </h3>
                    <p className="text-xs font-semibold text-slate-500 tabular-nums">
                      Order #{orderSlip.order?.orderNumber || orderSlip.order?.id || 'Created'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCloseSlipStayOnPos}
                  aria-label="Close order slip"
                  className="print:hidden p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 rounded-2xl bg-[#F8FAFC] border border-slate-200/80 p-3.5 text-xs">
                <div>
                  <p className="text-[11px] text-slate-400 font-semibold">{tr('Customer', lang)}</p>
                  <p className="font-extrabold text-slate-900">{orderSlip.customerName}</p>
                  <p className="text-slate-600 tabular-nums">{orderSlip.customerPhone}</p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] text-slate-400 font-semibold">{tr('Expected Delivery', lang)}</p>
                  <p className="font-extrabold text-slate-900 tabular-nums">
                    {orderSlip.deliveryDate || '—'}
                  </p>
                  {orderSlip.expressDelivery && (
                    <span className="inline-block mt-0.5 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                      Express Priority
                    </span>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  {tr('Garments', lang)} &amp; {tr('Services', lang)} ({orderSlip.totalPieces} {tr('pcs', lang)}
                  {orderSlip.totalWeightKg > 0 ? ` · ${formatKgLabel(orderSlip.totalWeightKg)}` : ''})
                </p>
                <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 px-3.5">
                  {orderSlip.items.map((item) => {
                    const unitWhole = toWholeAmount(item.unitPrice);
                    const serviceLabels = splitServiceNames(item.serviceName)
                      .map((s) => tCat(s))
                      .join(' + ');
                    return (
                      <div
                        key={item.lineKey}
                        className="py-2.5 flex items-center justify-between gap-2 text-xs tabular-nums"
                      >
                        <div>
                          <p className="font-extrabold text-slate-900">
                            {tCat(item.garmentName)} ({serviceLabels})
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {item.quantity} × {formatRupeesNoDecimal(unitWhole)}
                            {item.note ? ` · ${item.note}` : ''}
                          </p>
                        </div>
                        <span className="font-extrabold text-slate-900">
                          {formatRupeesNoDecimal(unitWhole * item.quantity)}
                        </span>
                      </div>
                    );
                  })}
                  {orderSlip.kgItems.map((kg) => {
                    const billableKg = Math.max(kg.weightKg, kg.minWeightKg);
                    const lineAmt = roundMoney2(billableKg * kg.ratePerKg);
                    return (
                      <div
                        key={kg.lineKey}
                        className="py-2.5 flex items-center justify-between gap-2 text-xs tabular-nums"
                      >
                        <div>
                          <p className="font-extrabold text-slate-900">
                            {kg.label} · KG ({kg.piecesInBag} pcs)
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {formatKgLabel(kg.weightKg)} @ {formatRupeesExact(kg.ratePerKg)}/kg
                          </p>
                        </div>
                        <span className="font-extrabold text-slate-900">
                          {formatRupeesExact(lineAmt)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {orderSlip.garmentPhotos.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Garment Condition Photos ({orderSlip.garmentPhotos.length})
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {orderSlip.garmentPhotos.map((p, idx) => (
                      <a
                        key={idx}
                        href={p.url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:border-indigo-300 text-xs"
                      >
                        <img
                          src={p.url}
                          alt={p.note || `Photo ${idx + 1}`}
                          className="w-8 h-8 rounded-lg object-cover"
                        />
                        <div className="text-[11px]">
                          <p className="font-bold text-slate-800">{p.note || `Photo #${idx + 1}`}</p>
                          <p className="text-indigo-600 font-semibold">View Photo</p>
                        </div>
                      </a>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-2xl bg-[#F8FAFC] border border-slate-200/80 p-3.5 space-y-1.5 text-xs tabular-nums">
                <div className="flex justify-between text-slate-600">
                  <span>{tr('Subtotal', lang)}</span>
                  <span className="font-bold text-slate-900">
                    {formatRupeesExact(orderSlip.itemsSubtotal)}
                  </span>
                </div>
                {toWholeAmount(orderSlip.expressFee) > 0 && (
                  <div className="flex justify-between text-amber-700">
                    <span>{tr('Express Priority', lang)}</span>
                    <span className="font-bold">
                      +{formatRupeesNoDecimal(orderSlip.expressFee)}
                    </span>
                  </div>
                )}
                {toWholeAmount(orderSlip.gstAmount) > 0 && (
                  <div className="flex justify-between text-slate-500">
                    <span>GST</span>
                    <span className="font-semibold">
                      {formatRupeesNoDecimal(orderSlip.gstAmount)}
                    </span>
                  </div>
                )}
                <div className="pt-1.5 border-t border-slate-200/80 flex justify-between text-sm font-extrabold text-slate-900">
                  <span>{tr('Grand Total', lang)}</span>
                  <span>{formatRupeesNoDecimal(orderSlip.grandTotal)}</span>
                </div>
                <div className="flex justify-between text-[11px] font-bold text-emerald-700">
                  <span>
                    {orderSlip.advancePaid > 0
                      ? `Advance Paid (${orderSlip.advanceMode})`
                      : 'Advance Paid'}
                  </span>
                  <span>{formatRupeesNoDecimal(orderSlip.advancePaid)}</span>
                </div>
                <div className="flex justify-between text-[11px] text-slate-600">
                  <span>{tr('Payment Mode', lang)}</span>
                  <span className="font-bold text-slate-800">
                    {orderSlip.advancePaid > 0 ? orderSlip.advanceMode : tr('Unpaid (Pay on Pickup)', lang)}
                  </span>
                </div>
                <div className="flex justify-between text-xs font-extrabold text-slate-800">
                  <span>{tr('Balance Due', lang)}</span>
                  <span>{formatRupeesNoDecimal(orderSlip.balanceDue)}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1 print:hidden">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="py-2.5 px-3.5 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition"
                >
                  <Printer className="w-4 h-4" />
                  <span>{tr('Print', lang)}</span>
                </button>

                {orderSlip.order?.publicToken && (
                  <a
                    href={`/track/${orderSlip.order.publicToken}`}
                    target="_blank"
                    rel="noreferrer"
                    className="py-2.5 px-3.5 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-indigo-600 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{tr('Track Link', lang)}</span>
                  </a>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 print:hidden">
                <button
                  type="button"
                  onClick={handleCloseSlipStayOnPos}
                  className="py-2.5 px-4 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-extrabold"
                >
                  New Bill
                </button>

                {onOrderCreatedRedirect && (
                  <button
                    type="button"
                    onClick={handleGoToOrdersFromSlip}
                    className="py-2.5 px-4 rounded-2xl bg-[#4F46E5] hover:bg-indigo-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5"
                  >
                    <span>{tr('Go to Orders', lang)}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}

      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl sm:text-[28px] font-extrabold text-slate-900 tracking-tight">
            {lang === 'te' ? 'కౌంటర్ బిల్లింగ్' : 'Counter Billing'}
          </h1>
          {backgroundSyncing && (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
              <Loader2 className="w-3 h-3 animate-spin" />
              <span>{tr('Syncing rates...', lang)}</span>
            </span>
          )}
        </div>

        {lastCreatedOrder && (
          <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
            <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
            <span>{tr('Last Bill:', lang)} {lastCreatedOrder.orderNumber}</span>
            {lastCreatedOrder.publicToken && (
              <a
                href={`/track/${lastCreatedOrder.publicToken}`}
                target="_blank"
                rel="noreferrer"
                className="underline text-[#4F46E5] ml-1"
              >
                Open Slip
              </a>
            )}
          </div>
        )}
      </div>

      {loadingPickupOrder && (
        <div className="shrink-0 rounded-2xl bg-[#EEF2FF] border border-[#C7D2FE] px-4 py-2.5 flex items-center gap-2 text-xs font-bold text-[#4338CA]">
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          <span>Loading doorstep pickup order for counter billing...</span>
        </div>
      )}

      {pickupLoadError && (
        <div className="shrink-0 rounded-2xl bg-rose-50 border border-rose-200 px-4 py-2.5 flex items-center justify-between gap-3 text-xs font-semibold text-rose-700">
          <span>{pickupLoadError}</span>
          <button
            type="button"
            onClick={exitPickupBillingMode}
            className="px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-rose-700 font-bold hover:bg-rose-100 transition shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {editingPickupOrder && (
        <div className="shrink-0 rounded-2xl bg-[#EEF2FF] border border-[#C7D2FE] px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[#4F46E5] text-white flex items-center justify-center shrink-0 shadow-xs">
              <Truck className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2 py-0.5 rounded-md bg-white border border-[#C7D2FE] text-[10px] font-extrabold uppercase tracking-wider text-[#4338CA] tabular-nums">
                  Doorstep Pickup · {editingPickupOrder.orderNumber}
                </span>
                <span className="text-xs font-extrabold text-slate-900 truncate">
                  {editingPickupOrder.customerName} (+91 {editingPickupOrder.customerPhone})
                </span>
              </div>
              <p className="text-[11px] text-slate-600 mt-0.5 truncate">
                {editingPickupOrder.addressLine
                  ? `${editingPickupOrder.addressLine}${editingPickupOrder.pincode ? `, ${editingPickupOrder.pincode}` : ''} · `
                  : ''}
                Select collected garments below — saving updates {editingPickupOrder.orderNumber} and sends the bill on WhatsApp.
              </p>
              {(editingPickupOrder.pickupProofPhotoUrl ||
                editingPickupOrder.pickupTaskNotes ||
                editingPickupOrder.notes) && (
                <div className="mt-1.5 flex items-center gap-2 flex-wrap">
                  {editingPickupOrder.pickupProofPhotoUrl && (
                    <a
                      href={editingPickupOrder.pickupProofPhotoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-white border border-[#C7D2FE] hover:bg-indigo-50 text-[11px] font-bold text-[#4338CA] transition"
                    >
                      <img
                        src={editingPickupOrder.pickupProofPhotoUrl}
                        alt="Pickup collection proof"
                        className="w-5 h-5 rounded object-cover border border-slate-200"
                      />
                      <span>View Pickup Photo</span>
                    </a>
                  )}
                  {(editingPickupOrder.pickupTaskNotes || editingPickupOrder.notes) && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/90 border border-[#C7D2FE] text-[11px] font-semibold text-slate-700">
                      <span>{editingPickupOrder.pickupTaskNotes || editingPickupOrder.notes}</span>
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={exitPickupBillingMode}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#C7D2FE] hover:bg-indigo-50 text-[#4338CA] text-xs font-bold transition shrink-0"
          >
            <X className="w-3.5 h-3.5" />
            <span>Exit Pickup Mode</span>
          </button>
        </div>
      )}

      {/* Mobile / Tablet (< lg) Mode Switcher */}
      <div className="lg:hidden grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-slate-200/75 border border-slate-200/80 shrink-0">
        <button
          type="button"
          onClick={() => setMobilePane('catalog')}
          className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-extrabold transition flex items-center justify-center gap-1.5 ${
            mobilePane === 'catalog'
              ? 'bg-white text-[#4338CA] shadow-xs'
              : 'text-slate-600'
          }`}
        >
          <span>{lang === 'te' ? 'దుస్తులు & సేవలు' : 'Garments & Services'}</span>
        </button>
        <button
          type="button"
          onClick={() => setMobilePane('bill')}
          className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-extrabold transition flex items-center justify-center gap-1.5 tabular-nums ${
            mobilePane === 'bill'
              ? 'bg-[#4F46E5] text-white shadow-xs'
              : 'text-slate-700'
          }`}
        >
          <span>{tr('Customer Bill', lang)}</span>
          {totals.totalPieces > 0 && (
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                mobilePane === 'bill'
                  ? 'bg-white/20 text-white'
                  : 'bg-[#4F46E5] text-white'
              }`}
            >
              {totals.totalPieces} · {formatRupeesNoDecimal(totals.grandTotal)}
            </span>
          )}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start lg:items-stretch lg:flex-1 lg:min-h-0">
        <div className={`${mobilePane === 'catalog' ? 'flex' : 'hidden lg:flex'} lg:col-span-8 flex-col gap-3.5 lg:h-full lg:min-h-0`}>
          <section aria-label="Garments" className="flex flex-col gap-2.5 lg:flex-1 lg:min-h-0">
            <div className="flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5">
                <h2 className="text-base font-extrabold text-slate-900">{tr('Garments', lang)}</h2>
                <button
                  type="button"
                  role="switch"
                  aria-checked={showKgSection}
                  onClick={() => toggleKgSection((v) => !v)}
                  className={`px-3 py-1 rounded-full text-[11px] font-extrabold border inline-flex items-center gap-2 transition ${
                    showKgSection
                      ? 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <Scale className="w-3.5 h-3.5" />
                  <span>KG Mode</span>
                  <span
                    className={`inline-block w-7 h-4 rounded-full relative transition ${
                      showKgSection ? 'bg-white/35' : 'bg-slate-200'
                    }`}
                  >
                    <span
                      className={`block w-3 h-3 rounded-full bg-white absolute top-0.5 transition-all ${
                        showKgSection ? 'left-3.5' : 'left-0.5'
                      }`}
                    />
                  </span>
                </button>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span>
                  {tr('Selected:', lang)}{' '}
                  <strong className="text-slate-900">
                    {selectedGarment ? pickLabel(selectedGarment.garmentName, selectedGarment.garmentNameTe, lang) : tr('None', lang)}
                  </strong>
                </span>
                {selectedGarment && (
                  <button
                    type="button"
                    onClick={() => setSelectedGarmentKey(null)}
                    className="text-[11px] font-semibold text-indigo-600 hover:underline"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            <div
              className={`bg-white border border-slate-200/80 rounded-3xl p-3.5 sm:p-4 shadow-2xs flex flex-col gap-3 lg:flex-1 lg:min-h-0 ${
                showKgSection ? 'overflow-visible' : ''
              }`}
            >
              {showKgSection ? (
                <div className="space-y-4 py-1">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900">KG Billing</h3>
                      <p className="text-[11px] text-slate-500">
                        Weight-based laundry entry · Turn off KG Mode to return to Garments &amp; Services
                      </p>
                    </div>
                    {totals.totalWeightKg > 0 && (
                      <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-extrabold tabular-nums">
                        {formatKgLabel(totals.totalWeightKg)} · {formatRupeesExact(totals.kgSubtotal)}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <KgServiceDropdown
                      value={kgServiceName}
                      onChange={(nextService) => {
                        setKgServiceName(nextService);
                        setKgLabel(nextService);
                      }}
                    />

                    <label className="space-y-1">
                      <span className="block text-[11px] font-bold text-slate-700">Weight (kg)</span>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={kgWeightInput}
                        onChange={(e) => setKgWeightInput(e.target.value)}
                        placeholder="e.g. 2.50"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-900 placeholder:text-slate-400 placeholder:font-normal tabular-nums"
                      />
                    </label>

                    <label className="space-y-1">
                      <span className="block text-[11px] font-bold text-slate-700">Pieces in Bag</span>
                      <input
                        type="number"
                        step="1"
                        min="1"
                        value={kgPiecesInput}
                        onChange={(e) => setKgPiecesInput(e.target.value)}
                        placeholder="e.g. 4"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-900 placeholder:text-slate-400 placeholder:font-normal tabular-nums"
                      />
                    </label>

                    <label className="space-y-1">
                      <span className="block text-[11px] font-bold text-slate-700">Rate (₹ / kg)</span>
                      <input
                        type="number"
                        step="1"
                        min="0"
                        value={kgRatePerKg}
                        onChange={(e) => setKgRatePerKg(e.target.value)}
                        placeholder="e.g. 70"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-900 placeholder:text-slate-400 placeholder:font-normal tabular-nums"
                      />
                    </label>

                    <label className="space-y-1">
                      <span className="block text-[11px] font-bold text-slate-700">Min Weight (kg)</span>
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        value={kgMinWeight}
                        onChange={(e) => setKgMinWeight(e.target.value)}
                        placeholder="Optional (0)"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-900 placeholder:text-slate-400 placeholder:font-normal tabular-nums"
                      />
                    </label>

                    <div className="sm:col-span-2 flex flex-wrap items-end gap-2">
                      {['0.5', '1', '2', '3', '5'].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setKgWeightInput(preset)}
                          className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-emerald-50 text-xs font-bold text-slate-700 tabular-nums"
                        >
                          {preset} kg
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={handleAddKgItem}
                        className="ml-auto px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add KG</span>
                      </button>
                    </div>
                  </div>

                  {kgItems.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-slate-100">
                      {kgItems.map((kg) => {
                        const billableKg = Math.max(kg.weightKg, kg.minWeightKg);
                        const lineAmt = roundMoney2(billableKg * kg.ratePerKg);
                        return (
                          <div
                            key={kg.lineKey}
                            className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2.5 text-xs tabular-nums"
                          >
                            <div>
                              <p className="font-extrabold text-slate-900">
                                {kg.label} · {formatKgLabel(kg.weightKg)} ({kg.piecesInBag} pcs)
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {formatRupeesExact(kg.ratePerKg)}/kg
                                {kg.minWeightKg > 0 && kg.weightKg < kg.minWeightKg
                                  ? ` · Billed at min ${formatKgLabel(billableKg)}`
                                  : ' · Exact weight'}
                              </p>
                            </div>
                            <div className="flex items-center gap-2.5">
                              <span className="font-extrabold text-slate-900">{formatRupeesExact(lineAmt)}</span>
                              <button
                                type="button"
                                onClick={() => handleRemoveKgItem(kg.lineKey)}
                                aria-label={`Remove KG item ${kg.label}`}
                                className="p-1 text-slate-400 hover:text-rose-600"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-slate-400 left-3.5 top-1/2 -translate-y-1/2 absolute pointer-events-none" />
                      <input
                        type="text"
                        value={garmentSearch}
                        onChange={(e) => setGarmentSearch(e.target.value)}
                        placeholder={lang === 'te' ? 'వస్త్రాలను వెతకండి (తెలుగు / English)...' : 'Search 270+ garments in English or తెలుగు...'}
                        className="w-full pl-10 pr-8 py-2.5 rounded-2xl border border-slate-200 bg-white text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
                      />
                      {garmentSearch && (
                        <button
                          type="button"
                          onClick={() => setGarmentSearch('')}
                          aria-label="Clear garment search"
                          className="p-1 text-slate-400 hover:text-slate-600 right-2.5 top-1/2 -translate-y-1/2 absolute"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 overflow-x-auto pb-0.5 shrink-0">
                    {categories.map((cat) => {
                      const active = selectedCategory === cat && !garmentSearch.trim();
                      const label =
                        cat === 'Popular'
                          ? lang === 'te'
                            ? '★ ప్రముఖమైనవి'
                            : '★ Popular'
                          : cat === 'All'
                            ? lang === 'te'
                              ? 'అన్నీ (All)'
                              : 'All'
                            : cat === 'Recent'
                              ? lang === 'te'
                                ? `ఇటీవలి (${recentGarmentKeys.length})`
                                : `Recent (${recentGarmentKeys.length})`
                              : pickLabel(cat, categoryTeMap[cat.toLowerCase()], lang);

                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setSelectedCategory(cat)}
                          className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap shrink-0 transition ${
                            active
                              ? 'bg-[#4F46E5] text-white border-[#4F46E5]'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>

                  {filteredGarments.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-400">
                      {backgroundSyncing
                        ? 'Loading garment catalog...'
                        : 'No garment types found for this filter.'}
                    </div>
                  ) : (
                    <div className="max-h-[44dvh] sm:max-h-[48dvh] lg:max-h-none lg:flex-1 lg:min-h-0 overflow-y-auto overscroll-contain pr-0.5 space-y-3">
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 gap-2 sm:gap-3">
                        {visibleFilteredGarments.map((g) => {
                          const qty = garmentCartCountMap.get(g.key) || 0;
                          const isSelected = selectedGarmentKey === g.key && qty > 0;
                          const mappedRates = Array.from(g.ratesByService.values());
                          const primaryGarmentLabel = pickLabel(g.garmentName, g.garmentNameTe, lang);
                          const secondaryGarmentLabel =
                            lang === 'te' ? g.garmentName : g.garmentNameTe;

                          return (
                            <div
                              key={g.key}
                              role="button"
                              tabIndex={0}
                              aria-pressed={isSelected}
                              aria-label={`Select ${g.garmentName}`}
                              onClick={() => handleTileTapIncrement(g)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  handleTileTapIncrement(g);
                                }
                              }}
                              className={`relative rounded-2xl border p-3 flex flex-col items-center justify-between gap-2 cursor-pointer transition select-none ${
                                isSelected
                                  ? 'border-[#4F46E5] bg-indigo-50/40 ring-2 ring-indigo-500/25'
                                  : 'border-slate-200/90 bg-white hover:border-slate-300'
                              }`}
                            >
                              <div className="w-full h-28 sm:h-32 rounded-2xl bg-white flex items-center justify-center overflow-hidden">
                                <CachedGarmentTileVisual
                                  garmentName={g.garmentName}
                                  categoryName={g.categoryName}
                                  imageUrl={g.imageUrl}
                                  slug={g.garmentSlug}
                                />
                              </div>

                              <div className="w-full text-center space-y-0.5">
                                <p className="text-xs sm:text-sm font-extrabold text-slate-900 line-clamp-1">
                                  {primaryGarmentLabel}
                                </p>
                                {secondaryGarmentLabel && (
                                  <p className="text-[11px] font-semibold text-indigo-700/80 line-clamp-1">
                                    {secondaryGarmentLabel}
                                  </p>
                                )}
                                <p className="text-[10px] text-slate-400">
                                  {mappedRates.length} {mappedRates.length === 1 ? tr('service', lang) : tr('services', lang)}
                                </p>
                              </div>

                              {qty === 0 ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handlePlusQty(g);
                                  }}
                                  className="w-full py-2 px-4 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-slate-900 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition"
                                >
                                  <Plus className="w-3.5 h-3.5 text-slate-700" />
                                  <span>{tr('Add', lang)}</span>
                                </button>
                              ) : (
                                <div
                                  onClick={(e) => e.stopPropagation()}
                                  className="w-full py-2 px-3.5 rounded-full bg-[#4F46E5] text-white flex items-center justify-between text-xs font-bold tabular-nums"
                                >
                                  <button
                                    type="button"
                                    onClick={() => handleMinusQty(g)}
                                    aria-label={`Decrease ${g.garmentName}`}
                                    className="p-0.5 hover:opacity-80"
                                  >
                                    <Minus className="w-3.5 h-3.5" />
                                  </button>
                                  <span data-testid={`garment-qty-${g.garmentName}`}>{qty}</span>
                                  <button
                                    type="button"
                                    onClick={() => handlePlusQty(g)}
                                    aria-label={`Increase ${g.garmentName}`}
                                    className="p-0.5 hover:opacity-80"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                      {filteredGarments.length > visibleTileLimit && (
                        <div className="pt-1 pb-1 text-center">
                          <button
                            type="button"
                            onClick={() => setVisibleTileLimit((prev) => prev + 36)}
                            className="px-4 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700"
                          >
                            {lang === 'te' ? `మరిన్ని దుస్తులు చూడండి (${filteredGarments.length - visibleTileLimit})` : `Show More Garments (${filteredGarments.length - visibleTileLimit} more)`}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </section>

          {!showKgSection && (
            <section aria-label="Services" className="shrink-0">
              <div className="bg-white border border-slate-200/80 rounded-3xl p-3.5 sm:p-4 shadow-sm space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                    <h2 className="text-base font-extrabold text-slate-900">{tr('Services', lang)}</h2>
                    <span className="text-xs text-slate-500">
                      {selectedGarment ? (
                        <>
                          {activeCartLine && activeCartLine.garmentKey === selectedGarment.key && !activeCartLine.rateId
                            ? (lang === 'te' ? 'సేవలను ఎంచుకోండి:' : 'Tap one or more services for')
                            : tr('Tap services to toggle for', lang)}{' '}
                          <strong className="text-indigo-700">
                            {pickLabel(selectedGarment.garmentName, selectedGarment.garmentNameTe, lang)}
                            {activeCartLine &&
                            activeCartLine.garmentKey === selectedGarment.key &&
                            (garmentTotalRowsMap.get(selectedGarment.key) || 0) > 1
                              ? ` #${cart.filter((c) => c.garmentKey === selectedGarment.key).findIndex((c) => c.lineKey === activeCartLine.lineKey) + 1}`
                              : ''}
                          </strong>
                        </>
                      ) : (
                        tr('Select a garment to see mapped service rates', lang)
                      )}
                    </span>
                  </div>

                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 text-slate-400 left-3 top-1/2 -translate-y-1/2 absolute pointer-events-none" />
                    <input
                      type="text"
                      value={serviceSearch}
                      onChange={(e) => setServiceSearch(e.target.value)}
                      placeholder={tr('Search enabled services...', lang)}
                      className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
                    />
                  </div>
                </div>

                {selectedGarment && unmappedServicesForSelected.length > 0 && (
                  <div
                    role="alert"
                    className="rounded-2xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900"
                  >
                    Price not available for <strong>{selectedGarment.garmentName}</strong> on{' '}
                    {unmappedServicesForSelected.map((s) => s.name).join(', ')}. Configure a rate in{' '}
                    <strong>Services &amp; Pricing</strong> to bill this service.
                  </div>
                )}

                {filteredEnabledServices.length === 0 ? (
                  <p className="text-xs text-slate-400 py-1.5">
                    {backgroundSyncing
                      ? tr('Loading enabled services...', lang)
                      : tr('No services are currently enabled for this store.', lang)}
                  </p>
                ) : (
                  <div className="flex flex-wrap items-center gap-2 max-h-24 overflow-y-auto overscroll-contain">
                    {filteredEnabledServices.map((svc) => {
                      const Icon = getServiceIcon(svc.name);
                      const mappedRate = selectedGarment
                        ? rateLookup.get(`${selectedGarment.key}::${svc.name.toLowerCase()}`)
                        : undefined;
                      const isUnmappedForSelected = Boolean(selectedGarment && !mappedRate);
                      const isSelectedInBill = activeLineServiceSet.has(svc.name.toLowerCase());

                      return (
                        <button
                          key={svc.id}
                          type="button"
                          disabled={isUnmappedForSelected}
                          title={
                            isUnmappedForSelected
                              ? `Price not available for ${selectedGarment?.garmentName} (${svc.name})`
                              : undefined
                          }
                          onClick={() => handleToggleService(svc)}
                          className={`px-3.5 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-2 transition tabular-nums ${
                            isUnmappedForSelected
                              ? 'bg-slate-50 text-slate-400 border-slate-200/80 cursor-not-allowed'
                              : isSelectedInBill
                                ? 'bg-[#EEF2FF] text-[#4338CA] border-[#4F46E5] ring-1 ring-[#4F46E5]/30'
                                : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <Icon
                            className={`w-3.5 h-3.5 ${
                              isUnmappedForSelected
                                ? 'text-slate-300'
                                : isSelectedInBill
                                  ? 'text-[#4F46E5]'
                                  : 'text-slate-400'
                            }`}
                          />
                          <span>{pickLabel(svc.name, svc.nameTe, lang)}</span>
                          {selectedGarment && mappedRate && (
                            <span
                              className={`px-1.5 py-0.5 rounded-md text-[11px] ${
                                isSelectedInBill
                                  ? 'bg-[#4F46E5] text-white'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {formatRupeesNoDecimal(mappedRate.basePrice)}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          )}
        </div>

        <div className={`${mobilePane === 'bill' ? 'flex' : 'hidden lg:flex'} lg:col-span-4 space-y-3 lg:h-full flex-col lg:min-h-0`}>
          <div className="flex items-center justify-between shrink-0">
            <h2 className="text-base font-extrabold text-slate-900">{tr('Customer Bill', lang)}</h2>
            <button
              type="button"
              onClick={() => setMobilePane('catalog')}
              className="lg:hidden px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-[#4338CA]"
            >
              + {lang === 'te' ? 'మరిన్ని దుస్తులు' : 'Add Items'}
            </button>
          </div>

          <form
            onSubmit={handleCheckout}
            className="bg-white border border-slate-200/90 rounded-3xl p-4 sm:p-5 shadow-lg ring-1 ring-slate-200/60 space-y-4 lg:flex-1 lg:overflow-y-auto lg:min-h-0 overscroll-contain"
          >
            <div className="space-y-2 relative">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-slate-800">
                    {tr('Customer Mobile', lang)}
                  </label>
                  <div className="relative">
                    <Phone className="w-3.5 h-3.5 text-slate-400 left-3 top-1/2 -translate-y-1/2 absolute" />
                    <input
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      required
                      readOnly={Boolean(editingPickupOrder)}
                      value={customerPhone}
                      onChange={(e) => {
                        if (editingPickupOrder) return;
                        setCustomerPhone(e.target.value.replace(/\D/g, '').slice(0, 10));
                      }}
                      placeholder={tr('10-digit mobile', lang)}
                      className={`w-full pl-8 pr-2.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold tabular-nums focus:outline-none ${
                        editingPickupOrder
                          ? 'bg-slate-50 text-slate-600 cursor-not-allowed'
                          : 'bg-white text-slate-900 focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500'
                      }`}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-slate-800">
                    {tr('Customer Name', lang)}
                  </label>
                  <div className="relative">
                    <User className="w-3.5 h-3.5 text-slate-400 left-3 top-1/2 -translate-y-1/2 absolute" />
                    <input
                      type="text"
                      required
                      readOnly={Boolean(editingPickupOrder)}
                      value={customerName}
                      onChange={(e) => {
                        if (editingPickupOrder) return;
                        setCustomerName(e.target.value);
                      }}
                      placeholder={tr('Customer name', lang)}
                      className={`w-full pl-8 pr-2.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold focus:outline-none ${
                        editingPickupOrder
                          ? 'bg-slate-50 text-slate-600 cursor-not-allowed'
                          : 'bg-white text-slate-900 focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500'
                      }`}
                    />
                  </div>
                </div>
              </div>

              <CustomerRecognitionStrip
                phoneDigits={customerPhone.replace(/\D/g, '')}
                loading={lookupLoading}
                found={lookupMatch.found}
                stats={lookupMatch.stats}
                onOpenHistory={() => setHistoryDrawerOpen(true)}
              />

              {customerSuggestions.length > 0 && !customerName && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-1.5 space-y-1">
                  {customerSuggestions.slice(0, 3).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setCustomerPhone(String(c.phone || '').slice(-10));
                        setCustomerName(c.name || '');
                        setCustomerSuggestions([]);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white hover:bg-indigo-50 text-left text-xs flex items-center justify-between"
                    >
                      <span className="font-bold text-slate-800">{c.name}</span>
                      <span className="text-slate-500 tabular-nums">{c.phone}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2 pt-1 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-700">{tr('Added Items', lang)}</span>
                {hasAnyBillItems && (
                  <button
                    type="button"
                    onClick={() => {
                      setCart([]);
                      setKgItems([]);
                      setSelectedGarmentKey(null);
                      setActiveLineKey(null);
                    }}
                    className="text-[11px] font-semibold text-rose-600 hover:underline"
                  >
                    Clear All
                  </button>
                )}
              </div>

              {cart.length === 0 && kgItems.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 py-5 px-3 text-center text-xs text-slate-400">
                  {tr('Select a garment and a service to add items to the bill.', lang)}
                </div>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
                  {cart.map((item) => {
                    const sameGarmentRows = cart.filter((c) => c.garmentKey === item.garmentKey);
                    const rowIndex = sameGarmentRows.findIndex((c) => c.lineKey === item.lineKey) + 1;
                    const showRowBadge = sameGarmentRows.length > 1;
                    const isFocused = activeCartLine?.lineKey === item.lineKey;
                    const needsService = !item.rateId || !item.serviceName;
                    const unitWhole = toWholeAmount(item.unitPrice);
                    const serviceList = splitServiceNames(item.serviceName);

                    return (
                      <div
                        key={item.lineKey}
                        onClick={() => {
                          setActiveLineKey(item.lineKey);
                          setSelectedGarmentKey(item.garmentKey);
                        }}
                        className={`rounded-2xl border p-2.5 space-y-2 tabular-nums cursor-pointer transition ${
                          needsService
                            ? 'border-amber-300 bg-amber-50/60 ring-1 ring-amber-200'
                            : isFocused
                              ? 'border-[#4F46E5] bg-indigo-50/40 ring-1 ring-[#4F46E5]/20'
                              : 'border-slate-200/80 bg-[#F8FAFC] hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-extrabold text-slate-900 truncate">
                              {tCat(item.garmentName)}
                              {showRowBadge ? ` · Group ${rowIndex}` : ''}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {item.quantity} {tr('pc', lang)} · {formatRupeesNoDecimal(unitWhole)} / pc
                              {item.note ? ` · ${item.note}` : ''}
                              {item.photoUrl ? ' · 📷' : ''}
                            </p>
                          </div>

                          <div
                            className="flex items-center gap-1.5 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white text-xs font-bold">
                              <button
                                type="button"
                                onClick={() => handleCartItemQtyDelta(item.lineKey, -1)}
                                aria-label={`Decrease bill item ${item.garmentName}`}
                                className="px-2 py-1 text-slate-600 hover:text-slate-900"
                              >
                                −
                              </button>
                              <span className="px-1.5 text-slate-900">{item.quantity}</span>
                              <button
                                type="button"
                                onClick={() => handleCartItemQtyDelta(item.lineKey, 1)}
                                aria-label={`Increase bill item ${item.garmentName}`}
                                className="px-2 py-1 text-slate-600 hover:text-slate-900"
                              >
                                +
                              </button>
                            </div>

                            <span className="text-xs font-extrabold text-slate-900 w-12 text-right">
                              {formatRupeesNoDecimal(unitWhole * item.quantity)}
                            </span>

                            <button
                              type="button"
                              onClick={() => handleRemoveCartItem(item.lineKey)}
                              className="p-1 text-slate-400 hover:text-rose-600"
                              aria-label={`Remove ${item.garmentName}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {serviceList.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1">
                            {serviceList.map((sName) => (
                              <span
                                key={sName}
                                className="px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200/80 text-[#4338CA] text-[10px] font-bold"
                              >
                                {tCat(sName)}
                              </span>
                            ))}
                          </div>
                        )}

                        <div className="flex items-center justify-between pt-0.5">
                          <span className="text-[10px] font-semibold text-slate-400">
                            {needsService
                              ? 'Select services in Services panel'
                              : isFocused
                                ? 'Selected — tap Services to add/remove'
                                : 'Tap card to edit services'}
                          </span>
                          {item.quantity > 1 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSplitSinglePiece(item);
                              }}
                              className="text-[10px] font-bold text-[#4338CA] hover:underline inline-flex items-center gap-1"
                            >
                              <Split className="w-3 h-3" />
                              <span>Split 1 pc for different service</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {kgItems.map((kg) => {
                    const billableKg = Math.max(kg.weightKg, kg.minWeightKg);
                    const lineAmt = roundMoney2(billableKg * kg.ratePerKg);
                    return (
                      <div
                        key={kg.lineKey}
                        className="rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-2.5 flex items-center justify-between gap-2 text-xs tabular-nums"
                      >
                        <div className="min-w-0">
                          <p className="font-extrabold text-slate-900 truncate">
                            {kg.label} · KG
                          </p>
                          <p className="text-[10px] text-slate-500">
                            {formatKgLabel(kg.weightKg)} · {kg.piecesInBag} pcs @ {formatRupeesExact(kg.ratePerKg)}/kg
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="font-extrabold text-slate-900">
                            {formatRupeesExact(lineAmt)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveKgItem(kg.lineKey)}
                            aria-label={`Remove bill KG item ${kg.label}`}
                            className="p-1 text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setShowNoteDrawer((v) => !v)}
                className="w-full py-2.5 px-3.5 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center justify-between"
              >
                <span className="inline-flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-slate-400" />
                  <span>
                    {canAttachConditionPhotos
                      ? tr('+ Add Note / Photo Proof', lang)
                      : '+ Add Garment Note'}
                  </span>
                </span>
                <span className="text-slate-400">{showNoteDrawer ? '▲' : '▼'}</span>
              </button>

              {showNoteDrawer && (
                <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-3 space-y-2.5">
                  <input
                    type="text"
                    value={itemNoteDraft}
                    onChange={(e) => setItemNoteDraft(e.target.value)}
                    placeholder={tr('Stain mark, missing button, torn sleeve, starch...', lang)}
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-800"
                  />
                  {canAttachConditionPhotos ? (
                    <>
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="px-3 py-1.5 rounded-xl border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100/70 text-[#4338CA] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
                          {uploadingPhoto ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Camera className="w-3.5 h-3.5" />
                          )}
                          <span>{uploadingPhoto ? tr('Uploading...', lang) : tr('Upload / Camera Photo', lang)}</span>
                          <input
                            type="file"
                            accept="image/*"
                            multiple
                            capture="environment"
                            disabled={uploadingPhoto}
                            onChange={(e) => {
                              void handleUploadPhotoFiles(e.target.files);
                              e.target.value = '';
                            }}
                            className="hidden"
                          />
                        </label>

                        <button
                          type="button"
                          onClick={applyNoteToLastItem}
                          className="ml-auto px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold"
                        >
                          Attach
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        <input
                          type="url"
                          value={itemPhotoDraft}
                          onChange={(e) => setItemPhotoDraft(e.target.value)}
                          placeholder={tr('Or paste photo URL (optional)', lang)}
                          className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-800"
                        />
                      </div>

                      {orderPhotos.length > 0 && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {orderPhotos.map((p, idx) => (
                            <div
                              key={idx}
                              className="relative group rounded-xl border border-slate-200 bg-white p-1 flex items-center gap-1.5"
                            >
                              <img
                                src={p.url}
                                alt={p.note || `Proof ${idx + 1}`}
                                className="w-10 h-10 rounded-lg object-cover"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setOrderPhotos((prev) => prev.filter((_, i) => i !== idx))
                                }
                                aria-label="Remove photo"
                                className="p-0.5 rounded-full bg-rose-50 text-rose-600 hover:bg-rose-100"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="inline-flex items-center gap-1 text-[11px] text-amber-800 font-semibold">
                        <Lock className="w-3 h-3 text-amber-600 shrink-0" />
                        <span>Photo proof available on Growth &amp; Pro</span>
                      </span>
                      <button
                        type="button"
                        onClick={applyNoteToLastItem}
                        className="px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold"
                      >
                        {tr('Attach', lang)}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="block text-[11px] font-bold text-slate-800">
                  {tr('Delivery Date & Slots', lang)}
                </label>
                {selectedDateSlot && (slotLimits.totalLimit > 0 || (expressDelivery && slotLimits.expressLimit > 0)) && (
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full tabular-nums ${
                      selectedDateBlocked
                        ? 'bg-rose-50 text-rose-700 border border-rose-200'
                        : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    }`}
                  >
                    {selectedDateSlot.isFull
                      ? `Date Full (${selectedDateSlot.totalBooked}/${selectedDateSlot.totalLimit})`
                      : expressDelivery && selectedDateSlot.expressLimit > 0
                        ? `Express: ${selectedDateSlot.expressRemaining} left`
                        : `${selectedDateSlot.totalRemaining} slots left`}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5">
                {(
                  [
                    { days: 0, label: tr('Today', lang) },
                    { days: 1, label: tr('Tomorrow', lang) },
                    { days: 2, label: tr('+2 Days', lang) },
                    { days: 3, label: tr('+3 Days', lang) },
                  ] as const
                ).map((opt) => {
                  const optDate = addDaysIsoDate(opt.days);
                  const slot = slotMap.get(optDate);
                  const isBlocked = Boolean(
                    slot && (slot.isFull || (expressDelivery && slot.isExpressFull)),
                  );
                  const remainingBadge =
                    slot && expressDelivery && slot.expressLimit > 0
                      ? `${slot.expressRemaining}`
                      : slot && slot.totalLimit > 0
                        ? `${slot.totalRemaining}`
                        : null;

                  return (
                    <button
                      key={opt.days}
                      type="button"
                      disabled={isBlocked}
                      onClick={() => handleDeliveryPreset(opt.days)}
                      className={`px-2.5 py-1.5 rounded-full text-[11px] font-bold border transition inline-flex items-center gap-1 ${
                        isBlocked
                          ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed line-through'
                          : deliveryPreset === opt.days && deliveryDate === optDate
                            ? 'bg-[#4F46E5] text-white border-[#4F46E5]'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {remainingBadge !== null && (
                        <span
                          className={`text-[9px] px-1 rounded-full tabular-nums ${
                            isBlocked
                              ? 'bg-rose-100 text-rose-600'
                              : deliveryPreset === opt.days && deliveryDate === optDate
                                ? 'bg-white/20 text-white'
                                : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {isBlocked ? tr('Full', lang) : remainingBadge}
                        </span>
                      )}
                    </button>
                  );
                })}

                <div className="relative col-span-2 sm:col-span-1 w-full sm:w-auto sm:flex-1 sm:min-w-[130px]">
                  <Calendar className="w-3.5 h-3.5 text-slate-400 right-2.5 top-1/2 -translate-y-1/2 absolute pointer-events-none" />
                  <input
                    type="date"
                    min={addDaysIsoDate(0)}
                    value={deliveryDate}
                    onChange={(e) => {
                      setDeliveryPreset(null);
                      setDeliveryDate(e.target.value);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-[11px] font-bold text-slate-800 tabular-nums"
                  />
                </div>
              </div>

              {selectedDateBlocked && (
                <p className="text-[11px] font-semibold text-rose-600">
                  {expressDelivery && selectedDateSlot?.isExpressFull && !selectedDateSlot?.isFull
                    ? `Express slots for ${deliveryDate} are full. Pick another date or disable Express Priority.`
                    : `All delivery slots for ${deliveryDate} are full. Please choose another date.`}
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200/90 bg-[#F8FAFC] px-3.5 py-2.5 flex items-center justify-between">
              <div>
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
                  <Zap className="w-3.5 h-3.5 text-amber-500" />
                  <span>
                    {tr('Express Priority', lang)} (+
                    {formatRupeesNoDecimal(
                      totals.totalPieces > 0
                        ? Math.ceil(totals.totalPieces / 10) * expressFeeUnit
                        : expressFeeUnit,
                    ).replace(/^₹/, '')}
                    )
                  </span>
                </span>
                <p className="text-[10px] font-semibold text-slate-500 mt-0.5 tabular-nums">
                  {formatRupeesNoDecimal(expressFeeUnit)} / 10 pcs · 1 Express order/mobile/day
                  {slotLimits.expressLimit > 0 && selectedDateSlot
                    ? ` · ${selectedDateSlot.expressRemaining ?? 0}/${slotLimits.expressLimit} slots left`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={expressDelivery}
                onClick={handleToggleExpress}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                  expressDelivery ? 'bg-[#4F46E5]' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition ${
                    expressDelivery ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11px] font-bold text-slate-800">
                {tr('Advance Paid', lang)}
              </label>
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                <div className="relative flex-1 min-w-[130px]">
                  <span className="text-xs font-bold text-slate-400 left-3 top-1/2 -translate-y-1/2 absolute">
                    ₹
                  </span>
                  <input
                    type="number"
                    step="1"
                    min={0}
                    max={totals.grandTotal || undefined}
                    placeholder="0"
                    value={advancePaidRaw === '0' ? '' : advancePaidRaw}
                    onChange={(e) =>
                      setAdvancePaidRaw(e.target.value.replace(/^0+(?=\d)/, ''))
                    }
                    className="w-full pl-7 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-900 tabular-nums"
                  />
                </div>

                <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 text-[11px] font-extrabold">
                  {(['CASH', 'UPI'] as const).map((mode) => (
                    <button
                      key={tr(mode, lang)}
                      type="button"
                      onClick={() => {
                        setAdvanceMode(mode);
                        if (advancePaidRaw) {
                          setAdvancePaidRaw(String(toWholeAmount(advancePaidRaw)));
                        }
                      }}
                      className={`px-3 py-1 rounded-lg transition ${
                        advanceMode === mode
                          ? 'bg-[#4F46E5] text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tr(mode, lang)}
                    </button>
                  ))}
                </div>
              </div>

              {advanceMode === 'UPI' && totals.advancePaid > 0 && (
                <UpiQrCode
                  upiId={tenant?.upiId}
                  payeeName={tenant?.name || 'VastraDesk Store'}
                  amount={totals.advancePaid}
                  orderNumber="ADVANCE"
                  compact
                />
              )}
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-4 space-y-2 text-xs tabular-nums">
              <div className="flex items-center justify-between text-slate-600">
                <span>Total Garments</span>
                <span className="font-bold text-slate-900">
                  {totals.totalPieces} pcs
                  {totals.totalWeightKg > 0 ? ` · ${formatKgLabel(totals.totalWeightKg)}` : ''}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-600">
                <span>{tr('Subtotal', lang)}</span>
                <span className="font-bold text-slate-900">
                  {formatRupeesExact(totals.itemsSubtotal)}
                </span>
              </div>
              {totals.appliedExpressFee > 0 && (
                <div className="flex items-center justify-between text-amber-700">
                  <span>{tr('Express Priority', lang)}</span>
                  <span className="font-bold">
                    +{formatRupeesNoDecimal(totals.appliedExpressFee)}
                  </span>
                </div>
              )}
              {gstEnabled && totals.gstAmount > 0 && (
                <div className="flex items-center justify-between text-slate-500">
                  <span>
                    GST ({gstRate}% {gstInclusive ? 'Incl.' : 'Excl.'})
                  </span>
                  <span className="font-semibold">
                    {formatRupeesNoDecimal(totals.gstAmount)}
                  </span>
                </div>
              )}
              <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between text-sm font-extrabold text-slate-900">
                <span>{tr('Grand Total', lang)}</span>
                <span>{formatRupeesNoDecimal(totals.grandTotal)}</span>
              </div>
              {totals.advancePaid > 0 && (
                <div className="flex items-center justify-between text-[11px] font-bold text-emerald-700">
                  <span>Balance Due at Pickup</span>
                  <span>{formatRupeesNoDecimal(totals.balanceDue)}</span>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting || !hasAnyBillItems || selectedDateBlocked || loadingPickupOrder}
              className="w-full py-3.5 px-4 rounded-2xl bg-[#4F46E5] hover:bg-indigo-700 text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-sm transition disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{editingPickupOrder ? 'Updating Pickup Bill...' : 'Creating Bill...'}</span>
                </>
              ) : editingPickupOrder ? (
                <span>Update {editingPickupOrder.orderNumber} &amp; Send Bill</span>
              ) : (
                <span>Create Bill &amp; Send Receipt</span>
              )}
            </button>
          </form>
        </div>
      </div>

      {/* Mobile Floating Review Bill Bar (only when viewing catalog and bill has items) */}
      {mobilePane === 'catalog' && hasAnyBillItems && (
        <div className="lg:hidden fixed bottom-[calc(4.35rem+env(safe-area-inset-bottom,0px))] inset-x-3 z-30">
          <button
            type="button"
            onClick={() => setMobilePane('bill')}
            className="w-full py-3 px-4 rounded-2xl bg-[#161B2E] text-white shadow-xl border border-slate-700 flex items-center justify-between text-xs font-extrabold tabular-nums"
          >
            <span>
              {totals.totalPieces} {tr('pcs', lang)} · {formatRupeesNoDecimal(totals.grandTotal)}
            </span>
            <span className="inline-flex items-center gap-1.5 text-indigo-300">
              <span>{lang === 'te' ? 'బిల్లు చూడండి' : 'Review Bill'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </button>
        </div>
      )}
    </div>
  );
};