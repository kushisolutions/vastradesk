import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Plus,
  Save,
  RotateCcw,
  Undo2,
  X,
  Loader2,
  Sparkles,
  Droplets,
  Flame,
  Wind,
  Scissors,
  Footprints,
  ShoppingBag,
  Zap,
  ShieldCheck,
  Tag,
  ChevronDown,
  Star,
  Camera,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import { apiFetch, clearApiCache } from '../lib/apiClient';
import { GarmentIcon } from '../components/GarmentIcon';
import { toast } from '../components/Toast';
import { pickLabel, useLanguage } from '../lib/useLanguage';
import { tr } from '../lib/i18n';

interface ServicesPricingPageProps {
  tenant?: any;
  onTenantUpdated?: (updated: any) => void;
}

interface PriceMappingRow {
  id: string;
  categoryId?: string;
  categoryName: string;
  categoryNameTe?: string | null;
  garmentTypeId?: string;
  garmentName: string;
  garmentNameTe?: string | null;
  garmentSlug?: string | null;
  imageUrl?: string | null;
  isPopular?: boolean;
  isGarmentEnabled?: boolean;
  serviceName: string;
  serviceNameTe?: string | null;
  basePrice: number;
  isActive: boolean;
}

interface StoreServiceItem {
  id: string;
  name: string;
  nameTe?: string | null;
  isActive: boolean;
}

interface CatalogCategoryItem {
  id: string;
  name: string;
  nameTe?: string | null;
}

interface CatalogGarmentTypeItem {
  id: string;
  name: string;
  nameTe?: string | null;
  slug?: string | null;
  imageUrl?: string | null;
  isPopular?: boolean;
  isEnabled?: boolean;
  categoryName: string;
}

interface ModalServiceRow {
  serviceName: string;
  serviceNameTe?: string | null;
  serviceActive: boolean;
  checked: boolean;
  price: string;
}

interface BillingRulesSnapshot {
  expressFee: number;
  gstEnabled: boolean;
  gstRate: number;
  gstInclusive: boolean;
  dailyExpressSlotLimit: number;
}

type ServiceFilterTab = 'ALL' | 'ON' | 'OFF';

type PendingDeleteTarget =
  | { kind: 'service'; service: StoreServiceItem }
  | { kind: 'rate'; row: PriceMappingRow }
  | null;

function parseExplicitBoolean(val: unknown): boolean | undefined {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    const normalized = val.trim().toLowerCase();
    if (normalized === 'true') return true;
    if (normalized === 'false') return false;
  }
  return undefined;
}

function normalizeServiceActive(raw: any, defaultEnabled = false): boolean {
  const explicit =
    parseExplicitBoolean(raw?.isActive) ??
    parseExplicitBoolean(raw?.active) ??
    parseExplicitBoolean(raw?.enabled);
  return explicit !== undefined ? explicit : defaultEnabled;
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

async function compressImageToDataUrl(file: File): Promise<string> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  if (file.size <= 350 * 1024 && /^data:image\/(jpeg|png|webp)/i.test(rawDataUrl)) {
    return rawDataUrl;
  }

  return new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 640;
      const ratio = Math.min(1, maxDim / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * ratio));
      canvas.height = Math.max(1, Math.round(img.height * ratio));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/webp', 0.85));
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

export const ServicesPricingPage: React.FC<ServicesPricingPageProps> = ({
  tenant,
  onTenantUpdated,
}) => {
  const { lang } = useLanguage();
  const storeScopeKey = String(tenant?.id || tenant?.storeCode || 'default-store');

  const [categories, setCategories] = useState<CatalogCategoryItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [popularOnly, setPopularOnly] = useState(false);
  const [serviceFilterTab, setServiceFilterTab] = useState<ServiceFilterTab>('ALL');
  const [showOnlyActiveRows, setShowOnlyActiveRows] = useState(true);
  const [visibleRowLimit, setVisibleRowLimit] = useState(100);

  const [storeServices, setStoreServices] = useState<StoreServiceItem[]>([]);
  const [savedServicesSnapshot, setSavedServicesSnapshot] = useState<StoreServiceItem[]>([]);

  const [catalogGarmentTypes, setCatalogGarmentTypes] = useState<CatalogGarmentTypeItem[]>([]);
  const [metaLoadedForStore, setMetaLoadedForStore] = useState<string>('');
  const [newServiceName, setNewServiceName] = useState('');
  const [addingService, setAddingService] = useState(false);

  const [rows, setRows] = useState<PriceMappingRow[]>([]);
  const [savedRowsSnapshot, setSavedRowsSnapshot] = useState<PriceMappingRow[]>([]);

  const [loading, setLoading] = useState(true);
  const [savingAll, setSavingAll] = useState(false);
  const [savingSlots, setSavingSlots] = useState(false);
  const [updatingGarmentId, setUpdatingGarmentId] = useState<string | null>(null);
  const photoUploadInputRef = useRef<HTMLInputElement | null>(null);
  const [photoTargetGarment, setPhotoTargetGarment] = useState<{
    garmentTypeId: string;
    garmentName: string;
  } | null>(null);

  // Billing Rules scoped to active store
  const [expressFee, setExpressFee] = useState<string>(() =>
    String(tenant?.expressFee ?? 0),
  );
  const [gstEnabled, setGstEnabled] = useState<boolean>(() =>
    Boolean(tenant?.gstEnabled),
  );
  const [gstRate, setGstRate] = useState<string>(() =>
    String(tenant?.gstRate ?? 18),
  );
  const [gstInclusive, setGstInclusive] = useState<boolean>(() =>
    tenant?.gstInclusive !== undefined ? Boolean(tenant.gstInclusive) : true,
  );
  const [dailyExpressSlotLimit, setDailyExpressSlotLimit] = useState<string>(() =>
    String(tenant?.dailyExpressSlotLimit ?? 0),
  );
  const [savedRulesSnapshot, setSavedRulesSnapshot] = useState<BillingRulesSnapshot>(() => ({
    expressFee: Math.max(0, Number(tenant?.expressFee ?? 0)),
    gstEnabled: Boolean(tenant?.gstEnabled),
    gstRate: Math.max(0, Number(tenant?.gstRate ?? 18)),
    gstInclusive: tenant?.gstInclusive !== undefined ? Boolean(tenant.gstInclusive) : true,
    dailyExpressSlotLimit: Math.max(0, Math.floor(Number(tenant?.dailyExpressSlotLimit ?? 0))),
  }));

  // Add Garment / Custom Garment Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [modalCategory, setModalCategory] = useState<string>('');
  const [modalGarmentName, setModalGarmentName] = useState('');
  const [modalGarmentNameTe, setModalGarmentNameTe] = useState('');
  const [modalImageUrl, setModalImageUrl] = useState('');
  const [modalUploadingImage, setModalUploadingImage] = useState(false);
  const [modalIsPopular, setModalIsPopular] = useState(false);
  const [garmentMenuOpen, setGarmentMenuOpen] = useState(false);
  const [modalActiveInPos, setModalActiveInPos] = useState(true);
  const [modalServiceRows, setModalServiceRows] = useState<ModalServiceRow[]>([]);
  const [savingModalGarment, setSavingModalGarment] = useState(false);
  const garmentPickerRef = useRef<HTMLDivElement | null>(null);

  // Styled Confirmation Modal State for deleting a service or price row
  const [pendingDelete, setPendingDelete] = useState<PendingDeleteTarget>(null);
  const [deletingServiceId, setDeletingServiceId] = useState<string | null>(null);
  const [deletingRateId, setDeletingRateId] = useState<string | null>(null);

  const isConfirmingDelete = Boolean(deletingServiceId || deletingRateId);

  useEffect(() => {
    if (!pendingDelete) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isConfirmingDelete) {
        setPendingDelete(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingDelete, isConfirmingDelete]);

  useEffect(() => {
    const nextRules: BillingRulesSnapshot = {
      expressFee: Math.max(0, Number(tenant?.expressFee ?? 0)),
      gstEnabled: Boolean(tenant?.gstEnabled),
      gstRate: Math.max(0, Number(tenant?.gstRate ?? 18)),
      gstInclusive:
        tenant?.gstInclusive !== undefined ? Boolean(tenant.gstInclusive) : true,
      dailyExpressSlotLimit: Math.max(
        0,
        Math.floor(Number(tenant?.dailyExpressSlotLimit ?? 0)),
      ),
    };
    setExpressFee(String(nextRules.expressFee));
    setGstEnabled(nextRules.gstEnabled);
    setGstRate(String(nextRules.gstRate));
    setGstInclusive(nextRules.gstInclusive);
    setDailyExpressSlotLimit(String(nextRules.dailyExpressSlotLimit));
    setSavedRulesSnapshot(nextRules);
  }, [
    storeScopeKey,
    tenant?.expressFee,
    tenant?.gstEnabled,
    tenant?.gstRate,
    tenant?.gstInclusive,
    tenant?.dailyExpressSlotLimit,
  ]);

  useEffect(() => {
    if (!garmentMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (garmentPickerRef.current && !garmentPickerRef.current.contains(e.target as Node)) {
        setGarmentMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [garmentMenuOpen]);

  const applyCatalogMeta = useCallback(
    (metaRes: any, currentRates: PriceMappingRow[]) => {
      const apiCats: CatalogCategoryItem[] = Array.isArray(metaRes?.categories)
        ? metaRes.categories
            .filter((c: any) => c?.isActive !== false)
            .map((c: any, idx: number) => ({
              id: String(c?.id || `cat-${idx}`),
              name: String(c?.name || '').trim(),
              nameTe: c?.nameTe ? String(c.nameTe) : null,
            }))
            .filter((c: CatalogCategoryItem) => Boolean(c.name))
        : [];

      const catMap = new Map<string, CatalogCategoryItem>(
        apiCats.map((c) => [c.id, c]),
      );

      const apiGarmentTypes: CatalogGarmentTypeItem[] = Array.isArray(metaRes?.garmentTypes)
        ? metaRes.garmentTypes
            .filter((gt: any) => gt?.isActive !== false)
            .map((gt: any) => ({
              id: String(gt?.id || ''),
              name: String(gt?.name || '').trim(),
              nameTe: gt?.nameTe ? String(gt.nameTe) : null,
              slug: gt?.slug ? String(gt.slug) : null,
              imageUrl: gt?.imageUrl ? String(gt.imageUrl) : null,
              isPopular: Boolean(gt?.isPopular),
              isEnabled: gt?.isEnabled !== undefined ? Boolean(gt.isEnabled) : true,
              categoryName:
                catMap.get(String(gt?.categoryId))?.name ||
                String(gt?.category?.name || '').trim(),
            }))
            .filter((gt: CatalogGarmentTypeItem) => Boolean(gt.name))
        : [];

      const catSeen = new Map<string, CatalogCategoryItem>();
      for (const c of apiCats) {
        catSeen.set(c.name.toLowerCase(), c);
      }
      for (const r of currentRates) {
        if (r.categoryName && !catSeen.has(r.categoryName.toLowerCase())) {
          catSeen.set(r.categoryName.toLowerCase(), {
            id: r.categoryId || r.categoryName,
            name: r.categoryName,
            nameTe: r.categoryNameTe || null,
          });
        }
      }

      const derivedCats = Array.from(catSeen.values());
      setCategories(derivedCats);
      setCatalogGarmentTypes(apiGarmentTypes);
      setMetaLoadedForStore(storeScopeKey);

      if (derivedCats.length > 0) {
        setModalCategory((prev) => prev || derivedCats[0].name);
      }
    },
    [storeScopeKey],
  );

  const ensureCatalogMeta = useCallback(async () => {
    if (metaLoadedForStore === storeScopeKey) return;
    try {
      const metaRes = await apiFetch('/api/v1/store/catalog-meta');
      applyCatalogMeta(metaRes, rows);
    } catch {
      const fallback = await apiFetch('/api/v1/store/catalog-hierarchy').catch(() => null);
      if (fallback) applyCatalogMeta(fallback, rows);
    }
  }, [metaLoadedForStore, storeScopeKey, applyCatalogMeta, rows]);

  const hasRowsRef = useRef(false);
  hasRowsRef.current = rows.length > 0;

  const loadCatalog = useCallback(async () => {
    if (!hasRowsRef.current) {
      setLoading(true);
    }
    try {
      const [servicesRaw, ratesRaw, metaRes] = await Promise.all([
        apiFetch('/api/v1/store/services-catalog'),
        apiFetch('/api/v1/store/rates'),
        apiFetch('/api/v1/store/catalog-meta').catch(() => null),
      ]);

      const rawServiceArr = Array.isArray(servicesRaw)
        ? servicesRaw
        : servicesRaw?.services || [];
      const rawRateArr = Array.isArray(ratesRaw) ? ratesRaw : ratesRaw?.rates || [];

      const apiServices: StoreServiceItem[] = rawServiceArr
        .map((s: any, idx: number) => ({
          id: String(s?.id || `${storeScopeKey}-svc-${idx}`),
          name: String(s?.name || '').trim(),
          nameTe: s?.nameTe ? String(s.nameTe) : null,
          isActive: normalizeServiceActive(s, false),
        }))
        .filter((s: StoreServiceItem) => Boolean(s.name));

      const apiRates: PriceMappingRow[] = rawRateArr.map((r: any, i: number) => ({
        id: String(r?.id || `${storeScopeKey}-rate-${i}`),
        categoryId: r?.categoryId ? String(r.categoryId) : undefined,
        categoryName: String(r?.categoryName || '').trim(),
        categoryNameTe: r?.categoryNameTe ? String(r.categoryNameTe) : null,
        garmentTypeId: r?.garmentTypeId ? String(r.garmentTypeId) : undefined,
        garmentName: String(r?.garmentTypeName || r?.garmentName || '').trim(),
        garmentNameTe: r?.garmentTypeNameTe ? String(r.garmentTypeNameTe) : null,
        garmentSlug: r?.garmentSlug ? String(r.garmentSlug) : null,
        imageUrl: r?.imageUrl ? String(r.imageUrl) : null,
        isPopular: Boolean(r?.isPopular),
        isGarmentEnabled: r?.isGarmentEnabled !== undefined ? Boolean(r.isGarmentEnabled) : true,
        serviceName: String(r?.serviceName || '').trim(),
        serviceNameTe: r?.serviceNameTe ? String(r.serviceNameTe) : null,
        basePrice: Number(r?.basePrice) || 0,
        isActive:
          r?.isVisibleInPos !== undefined
            ? Boolean(r.isVisibleInPos)
            : Boolean(r?.isActive ?? false),
      }));

      const derivedServicesMap = new Map<string, StoreServiceItem>();
      apiServices.forEach((s) => {
        derivedServicesMap.set(s.name.toLowerCase(), s);
      });
      apiRates.forEach((r) => {
        if (!r.serviceName) return;
        const key = r.serviceName.toLowerCase();
        if (!derivedServicesMap.has(key)) {
          derivedServicesMap.set(key, {
            id: `${storeScopeKey}-derived-${derivedServicesMap.size}`,
            name: r.serviceName,
            nameTe: r.serviceNameTe || null,
            isActive: Boolean(r.isActive),
          });
        }
      });

      const mergedServices = Array.from(derivedServicesMap.values());
      setStoreServices(mergedServices);
      setSavedServicesSnapshot(mergedServices);
      setRows(apiRates);
      setSavedRowsSnapshot(apiRates);
      if (metaRes) {
        applyCatalogMeta(metaRes, apiRates);
      } else {
        applyCatalogMeta({ categories: [], garmentTypes: [] }, apiRates);
      }
    } catch (err: any) {
      toast.error('Unable to load catalog', err?.message || 'Failed to load store services.');
    } finally {
      setLoading(false);
    }
  }, [storeScopeKey, applyCatalogMeta]);

  useEffect(() => {
    setSelectedCategory('All');
    setSearchQuery('');
    setServiceFilterTab('ALL');
    setPopularOnly(false);
    void loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    setVisibleRowLimit(100);
  }, [selectedCategory, searchQuery, popularOnly, showOnlyActiveRows]);

  const currentRules: BillingRulesSnapshot = useMemo(
    () => ({
      expressFee: Math.max(0, Number(expressFee) || 0),
      gstEnabled,
      gstRate: Math.max(0, Number(gstRate) || 0),
      gstInclusive,
      dailyExpressSlotLimit: Math.max(0, Math.floor(Number(dailyExpressSlotLimit) || 0)),
    }),
    [expressFee, gstEnabled, gstRate, gstInclusive, dailyExpressSlotLimit],
  );

  const dirtySummary = useMemo(() => {
    const savedSvcMap = new Map(
      savedServicesSnapshot.map((s) => [s.name.toLowerCase(), s.isActive]),
    );
    let serviceChanges = 0;
    for (const s of storeServices) {
      if (savedSvcMap.get(s.name.toLowerCase()) !== s.isActive) {
        serviceChanges++;
      }
    }

    const savedRowMap = new Map(
      savedRowsSnapshot.map((r) => [
        `${r.categoryName.toLowerCase()}::${r.garmentName.toLowerCase()}::${r.serviceName.toLowerCase()}`,
        r,
      ]),
    );
    let rateChanges = 0;
    for (const r of rows) {
      const key = `${r.categoryName.toLowerCase()}::${r.garmentName.toLowerCase()}::${r.serviceName.toLowerCase()}`;
      const prev = savedRowMap.get(key);
      if (!prev || prev.basePrice !== r.basePrice || prev.isActive !== r.isActive) {
        rateChanges++;
      }
    }
    if (rows.length !== savedRowsSnapshot.length) {
      rateChanges = Math.max(rateChanges, Math.abs(rows.length - savedRowsSnapshot.length));
    }

    const rulesChanged =
      currentRules.expressFee !== savedRulesSnapshot.expressFee ||
      currentRules.gstEnabled !== savedRulesSnapshot.gstEnabled ||
      currentRules.gstRate !== savedRulesSnapshot.gstRate ||
      currentRules.gstInclusive !== savedRulesSnapshot.gstInclusive ||
      currentRules.dailyExpressSlotLimit !== savedRulesSnapshot.dailyExpressSlotLimit;

    const totalChanges = serviceChanges + rateChanges + (rulesChanged ? 1 : 0);
    const parts: string[] = [];
    if (serviceChanges > 0) parts.push(`${serviceChanges} service${serviceChanges > 1 ? 's' : ''}`);
    if (rateChanges > 0) parts.push(`${rateChanges} rate${rateChanges > 1 ? 's' : ''}`);
    if (rulesChanged) parts.push('billing rules');

    return {
      isDirty: totalChanges > 0,
      totalChanges,
      label: parts.join(', ') || 'Unsaved changes',
    };
  }, [
    storeServices,
    savedServicesSnapshot,
    rows,
    savedRowsSnapshot,
    currentRules,
    savedRulesSnapshot,
  ]);

  const enabledCount = useMemo(
    () => storeServices.filter((s) => s.isActive).length,
    [storeServices],
  );

  const disabledCount = useMemo(
    () => storeServices.filter((s) => !s.isActive).length,
    [storeServices],
  );

  const visibleStoreServices = useMemo(() => {
    if (serviceFilterTab === 'ON') return storeServices.filter((s) => s.isActive);
    if (serviceFilterTab === 'OFF') return storeServices.filter((s) => !s.isActive);
    return storeServices;
  }, [storeServices, serviceFilterTab]);

  const categoryChoices = useMemo(
    () => categories.map((c) => c.name),
    [categories],
  );

  const garmentSuggestions = useMemo(() => {
    const seen = new Set<string>();
    const list: CatalogGarmentTypeItem[] = [];

    for (const gt of catalogGarmentTypes) {
      if (
        !modalCategory ||
        !gt.categoryName ||
        gt.categoryName.toLowerCase() === modalCategory.toLowerCase()
      ) {
        const key = gt.name.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          list.push(gt);
        }
      }
    }

    for (const r of rows) {
      if (
        r.garmentName &&
        (!modalCategory || r.categoryName.toLowerCase() === modalCategory.toLowerCase())
      ) {
        const key = r.garmentName.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          list.push({
            id: r.garmentTypeId || r.garmentName,
            name: r.garmentName,
            nameTe: r.garmentNameTe,
            slug: r.garmentSlug,
            imageUrl: r.imageUrl,
            categoryName: r.categoryName,
          });
        }
      }
    }

    return list;
  }, [catalogGarmentTypes, rows, modalCategory]);

  const filteredGarmentOptions = useMemo(() => {
    const q = modalGarmentName.trim().toLowerCase();
    if (!q) return garmentSuggestions;
    return garmentSuggestions.filter(
      (g) =>
        g.name.toLowerCase().includes(q) ||
        (g.nameTe || '').toLowerCase().includes(q),
    );
  }, [garmentSuggestions, modalGarmentName]);

  const activeServiceNames = useMemo(
    () => new Set(storeServices.filter((s) => s.isActive).map((s) => s.name.toLowerCase())),
    [storeServices],
  );

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((row) => {
      const catMatch =
        selectedCategory === 'All' ||
        row.categoryName.toLowerCase() === selectedCategory.toLowerCase();
      if (!catMatch) return false;

      if (popularOnly && !row.isPopular) return false;

      const serviceEnabled = activeServiceNames.has(row.serviceName.toLowerCase());
      const effectivelyActive = row.isActive && serviceEnabled && row.isGarmentEnabled !== false;
      if (showOnlyActiveRows && !effectivelyActive) return false;

      return (
        !q ||
        row.garmentName.toLowerCase().includes(q) ||
        (row.garmentNameTe || '').toLowerCase().includes(q) ||
        row.serviceName.toLowerCase().includes(q) ||
        (row.serviceNameTe || '').toLowerCase().includes(q) ||
        row.categoryName.toLowerCase().includes(q) ||
        (row.categoryNameTe || '').toLowerCase().includes(q)
      );
    });
  }, [rows, selectedCategory, popularOnly, searchQuery, showOnlyActiveRows, activeServiceNames]);

  const visibleRows = useMemo(
    () => filteredRows.slice(0, visibleRowLimit),
    [filteredRows, visibleRowLimit],
  );

  const handleAddStoreService = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newServiceName.trim();
    if (!clean) return;

    const existing = storeServices.find(
      (s) => s.name.toLowerCase() === clean.toLowerCase(),
    );
    if (existing) {
      setStoreServices((prev) =>
        prev.map((s) => (s.id === existing.id ? { ...s, isActive: true } : s)),
      );
      setNewServiceName('');
      toast.success(`Turned ON "${existing.name}"`, 'Click Save Changes to persist.');
      return;
    }

    setAddingService(true);
    try {
      const created = await apiFetch('/api/v1/store/services', {
        method: 'POST',
        body: JSON.stringify({ name: clean, isActive: true }),
      });

      const createdItem: StoreServiceItem = {
        id: String(created?.id || `${storeScopeKey}-svc-${Date.now()}`),
        name: String(created?.name || clean),
        nameTe: created?.nameTe ? String(created.nameTe) : null,
        isActive: normalizeServiceActive(created, true),
      };

      setStoreServices((prev) => [...prev, createdItem]);
      setSavedServicesSnapshot((prev) => [...prev, createdItem]);
      setNewServiceName('');
      toast.success(`Added service "${clean}"`);
    } catch (err: any) {
      toast.error('Unable to add service', err?.message || 'Failed to add service.');
    } finally {
      setAddingService(false);
    }
  };

  const handleToggleStoreService = (id: string) => {
    setStoreServices((prev) =>
      prev.map((s) => (s.id === id ? { ...s, isActive: !s.isActive } : s)),
    );
  };

  const handleDeleteStoreService = (svc: StoreServiceItem) => {
    setPendingDelete({ kind: 'service', service: svc });
  };

  const handleDeleteRateRow = (row: PriceMappingRow) => {
    setPendingDelete({ kind: 'rate', row });
  };

  const handleConfirmPendingDelete = async () => {
    if (!pendingDelete) return;

    if (pendingDelete.kind === 'service') {
      const svc = pendingDelete.service;
      setDeletingServiceId(svc.id);
      try {
        await apiFetch(`/api/v1/store/services/${svc.id}`, { method: 'DELETE' });
        setStoreServices((prev) => prev.filter((s) => s.id !== svc.id));
        setSavedServicesSnapshot((prev) => prev.filter((s) => s.id !== svc.id));
        setRows((prev) => prev.filter((r) => r.serviceName.toLowerCase() !== svc.name.toLowerCase()));
        setSavedRowsSnapshot((prev) =>
          prev.filter((r) => r.serviceName.toLowerCase() !== svc.name.toLowerCase()),
        );
        setPendingDelete(null);
        toast.success(`Deleted service "${svc.name}"`);
      } catch (err: any) {
        toast.error('Delete failed', err?.message || 'Could not delete service.');
      } finally {
        setDeletingServiceId(null);
      }
      return;
    }

    const row = pendingDelete.row;
    setDeletingRateId(row.id);
    try {
      await apiFetch(`/api/v1/store/rates/${row.id}`, { method: 'DELETE' });
      setRows((prev) => prev.filter((r) => r.id !== row.id));
      setSavedRowsSnapshot((prev) => prev.filter((r) => r.id !== row.id));
      setPendingDelete(null);
      toast.success(`Deleted ${row.garmentName} (${row.serviceName})`);
    } catch (err: any) {
      toast.error('Delete failed', err?.message || 'Could not delete item.');
    } finally {
      setDeletingRateId(null);
    }
  };

  const handlePriceChange = (id: string, val: string) => {
    const cleaned = val.replace(/^0+(?=\d)/, '');
    const numeric = cleaned === '' ? 0 : Math.max(0, Number(cleaned) || 0);
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, basePrice: numeric } : r)));
  };

  const handleToggleRow = (id: string) => {
    setRows((prev) =>
      prev.map((r) => (r.id === id ? { ...r, isActive: !r.isActive } : r)),
    );
  };

  const handlePatchGarmentMeta = async (
    garmentTypeId: string,
    patch: { isEnabled?: boolean; isPopular?: boolean; customImageUrl?: string },
    label: string,
  ) => {
    if (!garmentTypeId) return;
    setUpdatingGarmentId(garmentTypeId);
    try {
      const res = await apiFetch(`/api/v1/store/garments/${garmentTypeId}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      setRows((prev) =>
        prev.map((r) =>
          r.garmentTypeId === garmentTypeId
            ? {
                ...r,
                ...(patch.isEnabled !== undefined ? { isGarmentEnabled: Boolean(res?.isEnabled ?? patch.isEnabled) } : {}),
                ...(patch.isPopular !== undefined ? { isPopular: Boolean(res?.isPopular ?? patch.isPopular) } : {}),
                ...(patch.customImageUrl !== undefined ? { imageUrl: res?.customImageUrl || patch.customImageUrl } : {}),
              }
            : r,
        ),
      );
      toast.success(`Updated ${label}`);
    } catch (err: any) {
      toast.error('Update failed', err?.message || 'Could not update garment settings.');
    } finally {
      setUpdatingGarmentId(null);
    }
  };

  const handleGarmentPhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !photoTargetGarment) return;

    const { garmentTypeId, garmentName } = photoTargetGarment;
    setUpdatingGarmentId(garmentTypeId);
    try {
      const dataUrl = await compressImageToDataUrl(file);
      const uploaded = await apiFetch('/api/v1/orders/upload-photo', {
        method: 'POST',
        body: JSON.stringify({ dataUrl, fileName: file.name }),
      });
      if (!uploaded?.url) throw new Error('Image upload returned no URL.');
      await handlePatchGarmentMeta(
        garmentTypeId,
        { customImageUrl: uploaded.url },
        `photo for ${garmentName}`,
      );
    } catch (err: any) {
      toast.error('Photo upload failed', err?.message || 'Could not upload garment photo.');
      setUpdatingGarmentId(null);
    } finally {
      setPhotoTargetGarment(null);
    }
  };

  const handleModalImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setModalUploadingImage(true);
    try {
      const dataUrl = await compressImageToDataUrl(file);
      const uploaded = await apiFetch('/api/v1/orders/upload-photo', {
        method: 'POST',
        body: JSON.stringify({ dataUrl, fileName: file.name }),
      });
      if (uploaded?.url) {
        setModalImageUrl(uploaded.url);
        toast.success('Photo uploaded');
      }
    } catch (err: any) {
      toast.error('Photo upload failed', err?.message || 'Could not upload photo.');
    } finally {
      setModalUploadingImage(false);
    }
  };

  const openAddGarmentModal = () => {
    void ensureCatalogMeta();
    const defaultCat =
      selectedCategory !== 'All' ? selectedCategory : categoryChoices[0] || "Men's Wear";
    setModalCategory(defaultCat);
    setModalGarmentName('');
    setModalGarmentNameTe('');
    setModalImageUrl('');
    setModalIsPopular(false);
    setGarmentMenuOpen(false);
    setModalActiveInPos(true);
    setModalServiceRows(
      storeServices.map((svc, index) => ({
        serviceName: svc.name,
        serviceNameTe: svc.nameTe || null,
        serviceActive: svc.isActive,
        checked: svc.isActive && index < 2,
        price: '0',
      })),
    );
    setModalOpen(true);
  };

  const toggleModalServiceCheck = (serviceName: string) => {
    setModalServiceRows((prev) =>
      prev.map((m) => (m.serviceName === serviceName ? { ...m, checked: !m.checked } : m)),
    );
  };

  const updateModalServicePrice = (serviceName: string, price: string) => {
    const cleaned = price.replace(/^0+(?=\d)/, '');
    setModalServiceRows((prev) =>
      prev.map((m) => (m.serviceName === serviceName ? { ...m, price: cleaned } : m)),
    );
  };

  const handleSaveModalGarmentRates = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanGarment = modalGarmentName.trim();
    if (!cleanGarment) {
      toast.error('Garment required', 'Please enter or select a garment name.');
      return;
    }
    const chosen = modalServiceRows.filter((m) => m.checked);
    if (chosen.length === 0) {
      toast.error('Service required', 'Select at least one service.');
      return;
    }

    const catLabel = modalCategory || categoryChoices[0] || "Men's Wear";
    setSavingModalGarment(true);
    try {
      await apiFetch('/api/v1/store/garments', {
        method: 'POST',
        body: JSON.stringify({
          categoryName: catLabel,
          garmentName: cleanGarment,
          garmentNameTe: modalGarmentNameTe.trim() || undefined,
          imageUrl: modalImageUrl.trim() || undefined,
          isPopular: modalIsPopular,
          rates: chosen.map((c) => ({
            serviceName: c.serviceName,
            basePrice: Math.max(0, Number(c.price) || 0),
            isVisibleInPos: modalActiveInPos,
          })),
        }),
      });
      toast.success(`Saved garment "${cleanGarment}"`);
      setGarmentMenuOpen(false);
      setModalOpen(false);
      await loadCatalog();
    } catch (err: any) {
      toast.error('Save failed', err?.message || 'Could not save garment.');
    } finally {
      setSavingModalGarment(false);
    }
  };

  const handleSaveExpressSlots = async () => {
    if (savingSlots) return;
    const nextLimit = Math.max(0, Math.floor(Number(dailyExpressSlotLimit) || 0));
    setSavingSlots(true);
    try {
      const updated = await apiFetch('/api/v1/store/settings', {
        method: 'PATCH',
        body: JSON.stringify({ dailyExpressSlotLimit: nextLimit }),
      });
      clearApiCache();
      setDailyExpressSlotLimit(String(nextLimit));
      setSavedRulesSnapshot((prev) => ({
        ...prev,
        dailyExpressSlotLimit: nextLimit,
      }));
      if (updated) {
        onTenantUpdated?.(updated);
      }
      toast.success(
        nextLimit > 0
          ? `Saved Express Slots / Day: ${nextLimit}`
          : 'Saved Express Slots / Day: Unlimited',
      );
    } catch (err: any) {
      toast.error('Failed to save slots', err?.message || 'Could not update express slot limit.');
    } finally {
      setSavingSlots(false);
    }
  };

  const handleResetPrices = () => {
    setRows((prev) => prev.map((r) => ({ ...r, basePrice: 0 })));
  };

  const handleDiscardChanges = () => {
    setStoreServices(savedServicesSnapshot);
    setRows(savedRowsSnapshot);
    setExpressFee(String(savedRulesSnapshot.expressFee));
    setGstEnabled(savedRulesSnapshot.gstEnabled);
    setGstRate(String(savedRulesSnapshot.gstRate));
    setGstInclusive(savedRulesSnapshot.gstInclusive);
    setDailyExpressSlotLimit(String(savedRulesSnapshot.dailyExpressSlotLimit));
    toast.success('Discarded unsaved changes');
  };

  const handleSaveAllChanges = async () => {
    if (savingAll) return;
    setSavingAll(true);

    const payload = {
      tenantId: tenant?.id,
      storeCode: tenant?.storeCode,
      serviceStates: storeServices.map((s) => ({
        id: s.id,
        name: s.name,
        isActive: s.isActive,
      })),
      rates: rows.map((r) => ({
        categoryName: r.categoryName,
        garmentTypeName: r.garmentName,
        serviceName: r.serviceName,
        basePrice: r.basePrice,
        isVisibleInPos: r.isActive && activeServiceNames.has(r.serviceName.toLowerCase()),
      })),
      billingRules: {
        ...currentRules,
        dailyDeliverySlotLimit: 0,
      },
    };

    try {
      try {
        const res = await apiFetch('/api/v1/store/configuration', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        if (res?.billingRules) {
          onTenantUpdated?.(res.billingRules);
        }
      } catch {
        await apiFetch('/api/v1/store/rates/bulk', {
          method: 'POST',
          body: JSON.stringify({
            tenantId: tenant?.id,
            storeCode: tenant?.storeCode,
            rates: payload.rates,
            serviceStates: payload.serviceStates,
          }),
        });
        const updatedTenant = await apiFetch('/api/v1/store/settings', {
          method: 'PATCH',
          body: JSON.stringify(payload.billingRules),
        });
        if (updatedTenant) {
          onTenantUpdated?.(updatedTenant);
        }
      }

      clearApiCache();
      setSavedServicesSnapshot(storeServices);
      setSavedRowsSnapshot(rows);
      setSavedRulesSnapshot(currentRules);
      toast.success('Store changes saved', `Updated for ${tenant?.name || 'store'}.`);
    } catch (err: any) {
      toast.error('Save failed', err?.message || 'Failed to save changes.');
    } finally {
      setSavingAll(false);
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-3 sm:px-7 py-4 sm:py-6 pb-28 space-y-4 sm:space-y-5 overflow-x-clip">
      <input
        ref={photoUploadInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleGarmentPhotoFileChange}
        className="hidden"
      />

      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-extrabold text-slate-900 tracking-tight">
            {lang === 'te' ? 'సేవలు & ధరల పట్టిక' : 'Services & Pricing'}
          </h1>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full lg:w-auto">
          <div className="relative col-span-2 sm:col-span-1 w-full sm:w-56">
            <Search className="w-4 h-4 text-slate-400 left-3 top-1/2 -translate-y-1/2 absolute pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={lang === 'te' ? 'వస్త్రం లేదా సేవ వెతకండి...' : 'Filter garment or service...'}
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
            />
          </div>

          <button
            type="button"
            onClick={openAddGarmentModal}
            className="min-h-[40px] px-3 py-2 rounded-xl border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100/70 text-[#4338CA] text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span className="truncate">{tr('Add Custom Garment', lang)}</span>
          </button>

          <button
            type="button"
            onClick={handleSaveAllChanges}
            disabled={savingAll || !dirtySummary.isDirty}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#4F46E5] hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-xs whitespace-nowrap shrink-0 transition disabled:opacity-45"
          >
            {savingAll ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : (
              <Save className="w-4 h-4 shrink-0" />
            )}
            <span className="truncate">{savingAll ? tr('Saving...', lang) : tr('Save Changes', lang)}</span>
          </button>
        </div>
      </div>

      {/* Store Services Section */}
      <section className="bg-white border border-slate-200/80 rounded-3xl p-5 sm:p-6 shadow-2xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-extrabold text-slate-900">
                {lang === 'te' ? 'దుకాణం సేవలు' : 'Store Services'}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'ALL', label: `${tr('All', lang)} (${storeServices.length})` },
                  { id: 'ON', label: `${tr('Turned On', lang)} (${enabledCount})` },
                  { id: 'OFF', label: `${tr('Turned Off', lang)} (${disabledCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setServiceFilterTab(tab.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                    serviceFilterTab === tab.id
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
              <span className="text-xs text-slate-500 ml-1">
                Turned-on services appear in Counter Billing &amp; Online Ordering.
              </span>
            </div>
          </div>

          <form onSubmit={handleAddStoreService} className="flex items-center gap-2 w-full lg:w-auto">
            <input
              type="text"
              value={newServiceName}
              onChange={(e) => setNewServiceName(e.target.value)}
              placeholder={tr('New service name...', lang)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900 flex-1 sm:w-52 min-w-0 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
            />
            <button
              type="submit"
              disabled={addingService || !newServiceName.trim()}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 shrink-0"
            >
              {addingService ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Plus className="w-3.5 h-3.5" />
              )}
              <span>{tr('Add Service', lang)}</span>
            </button>
          </form>
        </div>

        <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 pt-1">
          {visibleStoreServices.map((svc) => {
            const ServiceIcon = getServiceIcon(svc.name);
            const displaySvcName = pickLabel(svc.name, svc.nameTe, lang);
            return (
              <div
                key={svc.id}
                className={`px-3 py-2 sm:py-1.5 rounded-xl border text-xs font-semibold flex sm:inline-flex items-center justify-between gap-2.5 transition ${
                  svc.isActive
                    ? 'bg-emerald-50/50 border-emerald-200 text-slate-900'
                    : 'bg-slate-50 border-slate-200 text-slate-500'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <ServiceIcon
                    className={`w-3.5 h-3.5 shrink-0 ${
                      svc.isActive ? 'text-emerald-600' : 'text-slate-400'
                    }`}
                  />
                  <span>{displaySvcName}</span>
                </span>
                <div className="inline-flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={svc.isActive}
                    onClick={() => handleToggleStoreService(svc.id)}
                    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                      svc.isActive ? 'bg-emerald-500' : 'bg-slate-300'
                    }`}
                    title={svc.isActive ? 'Turn off service' : 'Turn on service'}
                  >
                    <span
                      className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition ${
                        svc.isActive ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </button>
                  <button
                    type="button"
                    disabled={deletingServiceId === svc.id}
                    onClick={() => handleDeleteStoreService(svc)}
                    title={`Delete ${svc.name}`}
                    aria-label={`Delete ${svc.name}`}
                    className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-50 transition"
                  >
                    {deletingServiceId === svc.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Category Filter Pills */}
      <div className="flex items-center gap-2 overflow-x-auto sm:flex-wrap pb-0.5">
        <button
          type="button"
          onClick={() => setSelectedCategory('All')}
          className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap shrink-0 transition ${
            selectedCategory === 'All'
              ? 'bg-[#4F46E5] text-white border-[#4F46E5]'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          {lang === 'te' ? 'అన్నీ (All)' : 'All'}
        </button>
        {categories.map((cat) => {
          const active = selectedCategory === cat.name;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.name)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap shrink-0 transition ${
                active
                  ? 'bg-[#4F46E5] text-white border-[#4F46E5]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {pickLabel(cat.name, cat.nameTe, lang)}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setPopularOnly((v) => !v)}
          className={`px-3 py-1.5 rounded-full text-xs font-bold border inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition ${
            popularOnly
              ? 'bg-amber-500 text-white border-amber-500'
              : 'bg-white text-amber-700 border-amber-200 hover:bg-amber-50'
          }`}
        >
          <Star className={`w-3.5 h-3.5 ${popularOnly ? 'fill-white' : 'fill-amber-400'}`} />
          <span>{lang === 'te' ? 'ప్రముఖమైనవి' : 'Popular'}</span>
        </button>
      </div>

      {/* Main Split Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 bg-white border border-slate-200/80 rounded-3xl p-5 sm:p-6 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <h2 className="text-sm font-extrabold text-slate-900">
                {lang === 'te' ? 'దుస్తులు & సేవల ధరల పట్టిక' : 'Garment & Service Price Map'}
              </h2>
              <button
                type="button"
                onClick={() => setShowOnlyActiveRows((v) => !v)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition ${
                  showOnlyActiveRows
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-slate-100 text-slate-600 border-slate-200'
                }`}
              >
                {showOnlyActiveRows ? tr('Active Only', lang) : tr('All Rows', lang)}
              </button>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-400 tabular-nums">
                {filteredRows.length} {tr('items', lang)}
              </span>
              <button
                type="button"
                onClick={handleResetPrices}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-xs font-semibold inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{tr('Reset ₹0', lang)}</span>
              </button>
            </div>
          </div>

          {loading ? (
            <div className="space-y-2.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <div key={n} className="h-14 rounded-2xl bg-slate-100 animate-pulse" />
              ))}
            </div>
          ) : filteredRows.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 py-8 px-4 text-center text-xs text-slate-400">
              No active garment rate mappings in this view. Turn on a service above, switch to
              &ldquo;All Rows&rdquo;, or click &ldquo;Add Custom Garment&rdquo;.
            </div>
          ) : (
            <>
              <div className="divide-y divide-slate-100">
                {visibleRows.map((row) => {
                  const serviceEnabled = activeServiceNames.has(
                    row.serviceName.toLowerCase(),
                  );
                  const effectivelyActive =
                    row.isActive && serviceEnabled && row.isGarmentEnabled !== false;
                  const gLabel = pickLabel(row.garmentName, row.garmentNameTe, lang);
                  const cLabel = pickLabel(row.categoryName, row.categoryNameTe, lang);
                  const sLabel = pickLabel(row.serviceName, row.serviceNameTe, lang);

                  return (
                    <div
                      key={row.id}
                      className="py-3 flex items-center justify-between gap-2.5 sm:gap-3"
                    >
                      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                        <GarmentIcon
                          name={row.garmentName}
                          imageUrl={row.imageUrl}
                          slug={row.garmentSlug}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                            {gLabel}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {cLabel} → {sLabel}
                            {!serviceEnabled ? ' (Service Turned Off)' : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                        <div className="relative w-20 sm:w-24">
                          <span className="text-xs font-bold text-slate-400 left-3 top-1/2 -translate-y-1/2 absolute">
                            ₹
                          </span>
                          <input
                            type="number"
                            min={0}
                            placeholder="0"
                            value={row.basePrice === 0 ? '' : row.basePrice}
                            onChange={(e) => handlePriceChange(row.id, e.target.value)}
                            className="w-full pl-6 pr-3 py-1.5 rounded-full border border-slate-200 bg-white text-xs font-bold text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
                          />
                        </div>

                        <button
                          type="button"
                          role="switch"
                          aria-checked={effectivelyActive}
                          onClick={() => handleToggleRow(row.id)}
                          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
                            effectivelyActive ? 'bg-emerald-500' : 'bg-slate-300'
                          }`}
                        >
                          <span
                            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition duration-200 ease-in-out ${
                              effectivelyActive ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>

                        <button
                          type="button"
                          disabled={deletingRateId === row.id}
                          onClick={() => handleDeleteRateRow(row)}
                          title={`Delete ${row.garmentName} (${row.serviceName})`}
                          aria-label={`Delete ${row.garmentName} (${row.serviceName})`}
                          className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-50 transition"
                        >
                          {deletingRateId === row.id ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Trash2 className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {filteredRows.length > visibleRowLimit && (
                <div className="pt-3 text-center">
                  <button
                    type="button"
                    onClick={() => setVisibleRowLimit((prev) => prev + 100)}
                    className="px-5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700"
                  >
                    Show More ({filteredRows.length - visibleRowLimit} remaining)
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Right Card: Billing Rules */}
        <div className="lg:col-span-4 bg-white border border-slate-200/80 rounded-3xl p-5 sm:p-6 shadow-2xs space-y-5 lg:sticky lg:top-20">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-slate-900">{tr('Billing Rules', lang)}</h2>
            <span className="text-[11px] text-slate-400">{tr('Saved with Save Changes', lang)}</span>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">
              {tr('Express Priority Fee (₹)', lang)} / 10 pcs
            </label>
            <input
              type="number"
              min={0}
              placeholder="0"
              value={expressFee === '0' ? '' : expressFee}
              onChange={(e) => setExpressFee(e.target.value.replace(/^0+(?=\d)/, ''))}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-bold text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
            />
            <p className="text-[11px] text-slate-500">₹40 for up to 10 pairs, +₹40 per extra 10 pairs · Max 1 Express order/mobile/day</p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900">{tr('Delivery Slot Limits', lang)}</span>
              <span className="text-[11px] font-medium text-slate-400">{tr('0 = Unlimited', lang)}</span>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                {tr('Express Slots / Day', lang)}
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  placeholder="0 (Unlimited)"
                  value={dailyExpressSlotLimit === '0' ? '' : dailyExpressSlotLimit}
                  onChange={(e) =>
                    setDailyExpressSlotLimit(e.target.value.replace(/^0+(?=\d)/, ''))
                  }
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
                />
                <button
                  type="button"
                  onClick={() => void handleSaveExpressSlots()}
                  disabled={savingSlots}
                  className="px-3 py-2 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-bold inline-flex items-center gap-1 shrink-0 disabled:opacity-60 transition"
                >
                  {savingSlots ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>{tr('Save', lang)}</span>
                </button>
              </div>
            </div>
            <p className="text-[11px] text-slate-500">
              Controls daily Express slots on Counter Billing &amp; Online Customer Orders.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-4 space-y-3">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-xs font-bold text-slate-900">{tr('Enable GST on Bills', lang)}</span>
              <input
                type="checkbox"
                checked={gstEnabled}
                onChange={(e) => setGstEnabled(e.target.checked)}
                className="w-4 h-4 rounded accent-[#4F46E5]"
              />
            </label>

            {gstEnabled && (
              <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-200/70">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {tr('GST Slab', lang)}
                  </label>
                  <select
                    value={gstRate}
                    onChange={(e) => setGstRate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-900"
                  >
                    <option value="5">5% GST</option>
                    <option value="12">12% GST</option>
                    <option value="18">18% GST</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {tr('Pricing Type', lang)}
                  </label>
                  <div className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-white p-1 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setGstInclusive(true)}
                      className={`py-1 rounded-lg ${
                        gstInclusive
                          ? 'bg-[#4F46E5] text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tr('Incl.', lang)}
                    </button>
                    <button
                      type="button"
                      onClick={() => setGstInclusive(false)}
                      className={`py-1 rounded-lg ${
                        !gstInclusive
                          ? 'bg-[#4F46E5] text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tr('Excl.', lang)}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Floating Unsaved Changes Bar */}
      {dirtySummary.isDirty && (
        <div className="fixed bottom-[calc(4.35rem+env(safe-area-inset-bottom,0px))] lg:bottom-5 inset-x-3 lg:inset-x-auto lg:left-1/2 lg:-translate-x-1/2 z-40 bg-slate-900 text-white px-3.5 sm:px-4 py-2.5 rounded-2xl shadow-2xl border border-slate-700/80 flex flex-wrap items-center justify-between sm:justify-center gap-2 sm:gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-amber-300">
            <span className="w-2 h-2 rounded-full bg-amber-400" />
            <span>Unsaved: {dirtySummary.label}</span>
          </span>

          <button
            type="button"
            onClick={handleDiscardChanges}
            disabled={savingAll}
            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold inline-flex items-center gap-1 disabled:opacity-50"
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span>{tr('Discard', lang)}</span>
          </button>

          <button
            type="button"
            onClick={handleSaveAllChanges}
            disabled={savingAll}
            className="px-3.5 py-1.5 rounded-xl bg-[#4F46E5] hover:bg-indigo-600 text-white font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            {savingAll ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            <span>{savingAll ? tr('Saving...', lang) : tr('Save Changes', lang)}</span>
          </button>
        </div>
      )}

      {/* Styled Delete Confirmation Modal */}
      {pendingDelete && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => {
            if (!isConfirmingDelete) setPendingDelete(null);
          }}
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-rose-200/90 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-50 border border-rose-200/80 text-rose-600 flex items-center justify-center shrink-0 mt-0.5">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    {pendingDelete.kind === 'service'
                      ? `Delete service "${pendingDelete.service.name}"?`
                      : `Delete "${pendingDelete.row.garmentName} → ${pendingDelete.row.serviceName}"?`}
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    {pendingDelete.kind === 'service'
                      ? 'This will remove the service from your store and also delete its mapped garment price rows.'
                      : 'This will remove this garment service rate from your store pricing catalog.'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={isConfirmingDelete}
                onClick={() => setPendingDelete(null)}
                aria-label="Close modal"
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-2xl bg-rose-50/70 border border-rose-200/80 p-3.5 text-xs text-rose-800 font-medium">
              {pendingDelete.kind === 'service' ? (
                <span>
                  Service: <strong>{pendingDelete.service.name}</strong> · All linked price rows for this service will be removed immediately.
                </span>
              ) : (
                <span>
                  Item: <strong>{pendingDelete.row.garmentName}</strong> ({pendingDelete.row.categoryName}) · Service: <strong>{pendingDelete.row.serviceName}</strong> · Rate: <strong>₹{pendingDelete.row.basePrice}</strong>
                </span>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={isConfirmingDelete}
                onClick={() => setPendingDelete(null)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 transition disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isConfirmingDelete}
                onClick={() => void handleConfirmPendingDelete()}
                className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition disabled:opacity-60"
              >
                {isConfirmingDelete ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                <span>{isConfirmingDelete ? 'Deleting...' : 'Delete'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Custom Garment & Rates Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-2xs flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-hidden overscroll-contain">
          <div className="bg-white border border-slate-200 rounded-t-3xl sm:rounded-3xl max-w-xl w-full max-h-[92dvh] overflow-hidden overscroll-contain shadow-2xl flex flex-col pb-[env(safe-area-inset-bottom,0px)] sm:pb-0">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Add Custom Garment &amp; Rates
                </h3>
                <p className="text-xs text-slate-500">
                  Add a new garment or edit service rates (₹) and photo
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setGarmentMenuOpen(false);
                  setModalOpen(false);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              id="add-garment-rates-form"
              onSubmit={handleSaveModalGarmentRates}
              className="p-4 sm:p-6 overflow-y-auto overscroll-contain space-y-4 flex-1"
            >
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-800">
                  {tr('1. Category', lang)}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {categoryChoices.map((cat) => {
                    const active = modalCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => {
                          setModalCategory(cat);
                          setModalGarmentName('');
                        }}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                          active
                            ? 'bg-[#4F46E5] text-white border-[#4F46E5]'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div ref={garmentPickerRef} className="relative space-y-1.5">
                  <label className="block text-xs font-bold text-slate-800">
                    {tr('2. Garment Name (English)', lang)}
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type="text"
                      required
                      value={modalGarmentName}
                      onFocus={() => setGarmentMenuOpen(true)}
                      onChange={(e) => {
                        setModalGarmentName(e.target.value);
                        setGarmentMenuOpen(true);
                      }}
                      placeholder="e.g. Narayanpet Silk Saree"
                      className="w-full px-3.5 pr-9 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={() => setGarmentMenuOpen((v) => !v)}
                      aria-label="Toggle garment suggestions"
                      className="p-2 text-slate-400 hover:text-slate-700 absolute right-1 top-1/2 -translate-y-1/2 rounded-lg"
                    >
                      <ChevronDown
                        className={`w-4 h-4 transition-transform ${
                          garmentMenuOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                  </div>

                  {garmentMenuOpen && filteredGarmentOptions.length > 0 && (
                    <div className="absolute left-0 right-0 top-full mt-1.5 z-30 max-h-52 overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl divide-y divide-slate-100">
                      {filteredGarmentOptions.slice(0, 40).map((g) => (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => {
                            setModalGarmentName(g.name);
                            if (g.nameTe) setModalGarmentNameTe(g.nameTe);
                            if (g.imageUrl) setModalImageUrl(g.imageUrl);
                            setGarmentMenuOpen(false);
                          }}
                          className="w-full px-3 py-2 flex items-center gap-2.5 text-left text-xs font-semibold text-slate-800 hover:bg-slate-50"
                        >
                          <GarmentIcon
                            name={g.name}
                            imageUrl={g.imageUrl}
                            slug={g.slug}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="truncate">{g.name}</p>
                            {g.nameTe && (
                              <p className="text-[11px] text-indigo-700 truncate">{g.nameTe}</p>
                            )}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-800">
                    {tr('Telugu Name (తెలుగు పేరు)', lang)}
                  </label>
                  <input
                    type="text"
                    value={modalGarmentNameTe}
                    onChange={(e) => setModalGarmentNameTe(e.target.value)}
                    placeholder="ఉదా: పట్టు చీర"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
                  />
                </div>
              </div>

              {/* Garment Photo Upload */}
              <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <GarmentIcon
                    name={modalGarmentName || 'Garment'}
                    imageUrl={modalImageUrl || undefined}
                    size="md"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-800">{tr('Garment Photograph', lang)}</p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {modalImageUrl ? 'Custom image ready' : 'Auto-matched or upload custom photo'}
                    </p>
                  </div>
                </div>
                <label className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer inline-flex items-center gap-1.5 shrink-0">
                  {modalUploadingImage ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Camera className="w-3.5 h-3.5" />
                  )}
                  <span>{modalUploadingImage ? tr('Uploading...', lang) : tr('Upload Photo', lang)}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleModalImageUpload}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-800">
                    {tr('3. Services & Rates (₹)', lang)}
                  </label>
                  <span className="text-[11px] font-semibold text-indigo-600 tabular-nums">
                    {modalServiceRows.filter((s) => s.checked).length} selected
                  </span>
                </div>

                <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-2xl">
                  {modalServiceRows.map((svc) => {
                    const ServiceIcon = getServiceIcon(svc.serviceName);
                    return (
                      <div
                        key={svc.serviceName}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-3 bg-white"
                      >
                        <label className="flex items-center gap-2.5 cursor-pointer flex-1 min-w-0">
                          <input
                            type="checkbox"
                            checked={svc.checked}
                            onChange={() => toggleModalServiceCheck(svc.serviceName)}
                            className="w-4 h-4 rounded accent-[#4F46E5]"
                          />
                          <ServiceIcon className="w-3.5 h-3.5 text-[#4F46E5] shrink-0" />
                          <span className="text-xs font-semibold text-slate-800 truncate">
                            {pickLabel(svc.serviceName, svc.serviceNameTe, lang)}
                          </span>
                          {!svc.serviceActive && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 shrink-0">
                              Turned Off
                            </span>
                          )}
                        </label>

                        <div className="relative w-24 shrink-0">
                          <span className="text-xs font-bold text-slate-400 left-2.5 top-1/2 -translate-y-1/2 absolute">
                            ₹
                          </span>
                          <input
                            type="number"
                            min={0}
                            placeholder="0"
                            disabled={!svc.checked}
                            value={svc.price === '0' ? '' : svc.price}
                            onChange={(e) =>
                              updateModalServicePrice(svc.serviceName, e.target.value)
                            }
                            className="w-full pl-6 pr-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-900 tabular-nums disabled:bg-slate-50 disabled:text-slate-400"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="flex items-center justify-between rounded-2xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2.5 cursor-pointer">
                  <span className="text-xs font-bold text-slate-800">{tr('Active on POS', lang)}</span>
                  <input
                    type="checkbox"
                    checked={modalActiveInPos}
                    onChange={(e) => setModalActiveInPos(e.target.checked)}
                    className="w-4 h-4 accent-emerald-600 rounded"
                  />
                </label>

                <label className="flex items-center justify-between rounded-2xl border border-slate-200 bg-amber-50/50 px-3.5 py-2.5 cursor-pointer">
                  <span className="text-xs font-bold text-amber-800 inline-flex items-center gap-1">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                    <span>{tr('Mark Popular', lang)}</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={modalIsPopular}
                    onChange={(e) => setModalIsPopular(e.target.checked)}
                    className="w-4 h-4 accent-amber-500 rounded"
                  />
                </label>
              </div>
            </form>

            <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/70 flex items-center justify-end gap-2.5 shrink-0 rounded-b-3xl">
              <button
                type="button"
                onClick={() => {
                  setGarmentMenuOpen(false);
                  setModalOpen(false);
                }}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingModalGarment}
                form="add-garment-rates-form"
                className="px-5 py-2 rounded-xl bg-[#4F46E5] hover:bg-indigo-700 text-white text-xs font-bold shadow-xs inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {savingModalGarment && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{tr('Save Garment & Rates', lang)}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};