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
} from 'lucide-react';
import { apiFetch } from '../lib/apiClient';
import { GarmentIcon } from '../components/GarmentIcon';
import { toast } from '../components/Toast';

interface ServicesPricingPageProps {
  tenant?: any;
  onTenantUpdated?: (updated: any) => void;
}

interface PriceMappingRow {
  id: string;
  categoryName: string;
  garmentName: string;
  serviceName: string;
  basePrice: number;
  isActive: boolean;
}

interface StoreServiceItem {
  id: string;
  name: string;
  isActive: boolean;
}

interface CatalogGarmentTypeItem {
  id: string;
  name: string;
  categoryName: string;
}

interface ModalServiceRow {
  serviceName: string;
  serviceActive: boolean;
  checked: boolean;
  price: string;
}

interface BillingRulesSnapshot {
  expressFee: number;
  gstEnabled: boolean;
  gstRate: number;
  gstInclusive: boolean;
  dailyDeliverySlotLimit: number;
  dailyExpressSlotLimit: number;
}

type ServiceFilterTab = 'ALL' | 'ON' | 'OFF';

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

export const ServicesPricingPage: React.FC<ServicesPricingPageProps> = ({
  tenant,
  onTenantUpdated,
}) => {
  const storeScopeKey = String(tenant?.id || tenant?.storeCode || 'default-store');

  const [categories, setCategories] = useState<string[]>(['All']);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [serviceFilterTab, setServiceFilterTab] = useState<ServiceFilterTab>('ALL');
  const [showOnlyActiveRows, setShowOnlyActiveRows] = useState(true);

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
  const [dailyDeliverySlotLimit, setDailyDeliverySlotLimit] = useState<string>(() =>
    String(tenant?.dailyDeliverySlotLimit ?? 0),
  );
  const [dailyExpressSlotLimit, setDailyExpressSlotLimit] = useState<string>(() =>
    String(tenant?.dailyExpressSlotLimit ?? 0),
  );
  const [savedRulesSnapshot, setSavedRulesSnapshot] = useState<BillingRulesSnapshot>(() => ({
    expressFee: Math.max(0, Number(tenant?.expressFee ?? 0)),
    gstEnabled: Boolean(tenant?.gstEnabled),
    gstRate: Math.max(0, Number(tenant?.gstRate ?? 18)),
    gstInclusive: tenant?.gstInclusive !== undefined ? Boolean(tenant.gstInclusive) : true,
    dailyDeliverySlotLimit: Math.max(0, Math.floor(Number(tenant?.dailyDeliverySlotLimit ?? 0))),
    dailyExpressSlotLimit: Math.max(0, Math.floor(Number(tenant?.dailyExpressSlotLimit ?? 0))),
  }));

  // Add Garment Rates Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [modalCategory, setModalCategory] = useState<string>('');
  const [modalGarmentName, setModalGarmentName] = useState('');
  const [garmentMenuOpen, setGarmentMenuOpen] = useState(false);
  const [modalActiveInPos, setModalActiveInPos] = useState(true);
  const [modalServiceRows, setModalServiceRows] = useState<ModalServiceRow[]>([]);
  const garmentPickerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const nextRules: BillingRulesSnapshot = {
      expressFee: Math.max(0, Number(tenant?.expressFee ?? 0)),
      gstEnabled: Boolean(tenant?.gstEnabled),
      gstRate: Math.max(0, Number(tenant?.gstRate ?? 18)),
      gstInclusive:
        tenant?.gstInclusive !== undefined ? Boolean(tenant.gstInclusive) : true,
      dailyDeliverySlotLimit: Math.max(
        0,
        Math.floor(Number(tenant?.dailyDeliverySlotLimit ?? 0)),
      ),
      dailyExpressSlotLimit: Math.max(
        0,
        Math.floor(Number(tenant?.dailyExpressSlotLimit ?? 0)),
      ),
    };
    setExpressFee(String(nextRules.expressFee));
    setGstEnabled(nextRules.gstEnabled);
    setGstRate(String(nextRules.gstRate));
    setGstInclusive(nextRules.gstInclusive);
    setDailyDeliverySlotLimit(String(nextRules.dailyDeliverySlotLimit));
    setDailyExpressSlotLimit(String(nextRules.dailyExpressSlotLimit));
    setSavedRulesSnapshot(nextRules);
  }, [
    storeScopeKey,
    tenant?.expressFee,
    tenant?.gstEnabled,
    tenant?.gstRate,
    tenant?.gstInclusive,
    tenant?.dailyDeliverySlotLimit,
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
      const apiCats: string[] = Array.isArray(metaRes?.categories)
        ? metaRes.categories
            .filter((c: any) => c?.isActive !== false)
            .map((c: any) => String(c?.name || '').trim())
            .filter(Boolean)
        : [];

      const catMap = new Map<string, string>(
        (Array.isArray(metaRes?.categories) ? metaRes.categories : []).map((c: any) => [
          String(c.id),
          String(c.name || '').trim(),
        ]),
      );

      const apiGarmentTypes: CatalogGarmentTypeItem[] = Array.isArray(metaRes?.garmentTypes)
        ? metaRes.garmentTypes
            .filter((gt: any) => gt?.isActive !== false)
            .map((gt: any) => ({
              id: String(gt?.id || ''),
              name: String(gt?.name || '').trim(),
              categoryName:
                catMap.get(String(gt?.categoryId)) ||
                String(gt?.category?.name || '').trim(),
            }))
            .filter((gt: CatalogGarmentTypeItem) => Boolean(gt.name))
        : [];

      const derivedCats = Array.from(
        new Set([
          ...apiCats,
          ...apiGarmentTypes.map((gt) => gt.categoryName).filter(Boolean),
          ...currentRates.map((r) => r.categoryName).filter(Boolean),
        ]),
      );

      setCategories(['All', ...derivedCats]);
      setCatalogGarmentTypes(apiGarmentTypes);
      setMetaLoadedForStore(storeScopeKey);

      if (derivedCats.length > 0) {
        setModalCategory((prev) => prev || derivedCats[0]);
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

  // Reload per store whenever storeScopeKey changes
  useEffect(() => {
    let active = true;
    setLoading(true);
    setSelectedCategory('All');
    setSearchQuery('');
    setServiceFilterTab('ALL');
    setStoreServices([]);
    setSavedServicesSnapshot([]);
    setRows([]);
    setSavedRowsSnapshot([]);

    const loadSectionsForStore = async () => {
      try {
        const [servicesRaw, ratesRaw] = await Promise.all([
          apiFetch('/api/v1/store/services-catalog'),
          apiFetch('/api/v1/store/rates'),
        ]);
        if (!active) return;

        const rawServiceArr = Array.isArray(servicesRaw)
          ? servicesRaw
          : servicesRaw?.services || [];
        const rawRateArr = Array.isArray(ratesRaw) ? ratesRaw : ratesRaw?.rates || [];

        const apiServices: StoreServiceItem[] = rawServiceArr
          .map((s: any, idx: number) => ({
            id: String(s?.id || `${storeScopeKey}-svc-${idx}`),
            name: String(s?.name || '').trim(),
            isActive: normalizeServiceActive(s, false),
          }))
          .filter((s: StoreServiceItem) => Boolean(s.name));

        const apiRates: PriceMappingRow[] = rawRateArr.map((r: any, i: number) => ({
          id: String(r?.id || `${storeScopeKey}-rate-${i}`),
          categoryName: String(r?.categoryName || '').trim(),
          garmentName: String(r?.garmentTypeName || r?.garmentName || '').trim(),
          serviceName: String(r?.serviceName || '').trim(),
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
              isActive: Boolean(r.isActive),
            });
          }
        });

        const mergedServices = Array.from(derivedServicesMap.values());
        const rateCats = Array.from(
          new Set(apiRates.map((r) => r.categoryName).filter(Boolean)),
        );

        setStoreServices(mergedServices);
        setSavedServicesSnapshot(mergedServices);
        setRows(apiRates);
        setSavedRowsSnapshot(apiRates);
        setCategories(['All', ...rateCats]);
        if (rateCats.length > 0) {
          setModalCategory(rateCats[0]);
        }
        setLoading(false);

        const metaRes = await apiFetch('/api/v1/store/catalog-meta').catch(() => null);
        if (active && metaRes) {
          applyCatalogMeta(metaRes, apiRates);
        }
      } catch {
        try {
          const res = await apiFetch('/api/v1/store/catalog-hierarchy');
          if (!active || !res) return;

          const rawRateArr = Array.isArray(res.rates) ? res.rates : [];

          const apiServices: StoreServiceItem[] = Array.isArray(res.services)
            ? res.services
                .map((s: any, idx: number) => ({
                  id: String(s?.id || `${storeScopeKey}-svc-${idx}`),
                  name: String(s?.name || '').trim(),
                  isActive: normalizeServiceActive(s, false),
                }))
                .filter((s: StoreServiceItem) => Boolean(s.name))
            : [];

          const apiRates: PriceMappingRow[] = rawRateArr.map((r: any, i: number) => ({
            id: String(r?.id || `${storeScopeKey}-rate-${i}`),
            categoryName: String(r?.categoryName || '').trim(),
            garmentName: String(r?.garmentTypeName || r?.garmentName || '').trim(),
            serviceName: String(r?.serviceName || '').trim(),
            basePrice: Number(r?.basePrice) || 0,
            isActive:
              r?.isVisibleInPos !== undefined
                ? Boolean(r.isVisibleInPos)
                : Boolean(r?.isActive ?? false),
          }));

          setStoreServices(apiServices);
          setSavedServicesSnapshot(apiServices);
          setRows(apiRates);
          setSavedRowsSnapshot(apiRates);
          applyCatalogMeta(res, apiRates);
        } catch (err: any) {
          if (!active) return;
          toast.error('Unable to load catalog', err?.message || 'Failed to load store services.');
        } finally {
          if (active) setLoading(false);
        }
      }
    };

    void loadSectionsForStore();

    return () => {
      active = false;
    };
  }, [storeScopeKey, applyCatalogMeta]);

  const currentRules: BillingRulesSnapshot = useMemo(
    () => ({
      expressFee: Math.max(0, Number(expressFee) || 0),
      gstEnabled,
      gstRate: Math.max(0, Number(gstRate) || 0),
      gstInclusive,
      dailyDeliverySlotLimit: Math.max(0, Math.floor(Number(dailyDeliverySlotLimit) || 0)),
      dailyExpressSlotLimit: Math.max(0, Math.floor(Number(dailyExpressSlotLimit) || 0)),
    }),
    [expressFee, gstEnabled, gstRate, gstInclusive, dailyDeliverySlotLimit, dailyExpressSlotLimit],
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
      if (
        !prev ||
        prev.basePrice !== r.basePrice ||
        prev.isActive !== r.isActive
      ) {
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
      currentRules.dailyDeliverySlotLimit !== savedRulesSnapshot.dailyDeliverySlotLimit ||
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
    () => categories.filter((c) => c !== 'All'),
    [categories],
  );

  const garmentSuggestions = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];

    for (const gt of catalogGarmentTypes) {
      if (
        !modalCategory ||
        !gt.categoryName ||
        gt.categoryName.toLowerCase() === modalCategory.toLowerCase()
      ) {
        const key = gt.name.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          list.push(gt.name);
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
          list.push(r.garmentName);
        }
      }
    }

    return list;
  }, [catalogGarmentTypes, rows, modalCategory]);

  const filteredGarmentOptions = useMemo(() => {
    const q = modalGarmentName.trim().toLowerCase();
    if (!q) return garmentSuggestions;
    return garmentSuggestions.filter((g) => g.toLowerCase().includes(q));
  }, [garmentSuggestions, modalGarmentName]);

  const activeServiceNames = useMemo(
    () => new Set(storeServices.filter((s) => s.isActive).map((s) => s.name.toLowerCase())),
    [storeServices],
  );

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((row) => {
      const serviceEnabled = activeServiceNames.has(row.serviceName.toLowerCase());
      const effectivelyActive = row.isActive && serviceEnabled;
      if (showOnlyActiveRows && !effectivelyActive) return false;

      const catMatch =
        selectedCategory === 'All' ||
        row.categoryName.toLowerCase() === selectedCategory.toLowerCase();
      const qMatch =
        !q ||
        row.garmentName.toLowerCase().includes(q) ||
        row.serviceName.toLowerCase().includes(q) ||
        row.categoryName.toLowerCase().includes(q);
      return catMatch && qMatch;
    });
  }, [rows, selectedCategory, searchQuery, showOnlyActiveRows, activeServiceNames]);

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
        body: JSON.stringify({
          name: clean,
          isActive: true,
        }),
      });

      const createdItem: StoreServiceItem = {
        id: String(created?.id || `${storeScopeKey}-svc-${Date.now()}`),
        name: String(created?.name || clean),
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

  const openAddGarmentModal = () => {
    void ensureCatalogMeta();
    const defaultCat =
      selectedCategory !== 'All' ? selectedCategory : categoryChoices[0] || '';
    setModalCategory(defaultCat);
    setModalGarmentName('');
    setGarmentMenuOpen(false);
    setModalActiveInPos(true);
    setModalServiceRows(
      storeServices.map((svc, index) => ({
        serviceName: svc.name,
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

  const handleSaveModalGarmentRates = (e: React.FormEvent) => {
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

    const catLabel = modalCategory || categoryChoices[0] || 'General';

    setRows((prev) => {
      const next = [...prev];
      for (const item of chosen) {
        const parsedPrice = Math.max(0, Number(item.price) || 0);
        const existingIdx = next.findIndex(
          (r) =>
            r.categoryName.toLowerCase() === catLabel.toLowerCase() &&
            r.garmentName.toLowerCase() === cleanGarment.toLowerCase() &&
            r.serviceName.toLowerCase() === item.serviceName.toLowerCase(),
        );
        if (existingIdx !== -1) {
          next[existingIdx] = {
            ...next[existingIdx],
            basePrice: parsedPrice,
            isActive: modalActiveInPos,
          };
        } else {
          next.unshift({
            id: `${storeScopeKey}-rate-${Date.now()}-${item.serviceName}`,
            categoryName: catLabel,
            garmentName: cleanGarment,
            serviceName: item.serviceName,
            basePrice: parsedPrice,
            isActive: modalActiveInPos,
          });
        }
      }
      return next;
    });

    setGarmentMenuOpen(false);
    setModalOpen(false);
    toast.success(
      `Added ${chosen.length} rate(s) for ${cleanGarment}`,
      'Click Save Changes to persist.',
    );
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
    setDailyDeliverySlotLimit(String(savedRulesSnapshot.dailyDeliverySlotLimit));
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
        isVisibleInPos:
          r.isActive && activeServiceNames.has(r.serviceName.toLowerCase()),
      })),
      billingRules: currentRules,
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
    <div className="max-w-[1440px] mx-auto px-4 sm:px-7 py-6 pb-24 space-y-5">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-extrabold text-slate-900 tracking-tight">
            Services &amp; Pricing
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Manage offered services, garment rates, and billing rules
            {tenant?.name ? ` · ${tenant.name}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-full sm:w-60">
            <Search className="w-4 h-4 text-slate-400 left-3 top-1/2 -translate-y-1/2 absolute pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter garment or service..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
            />
          </div>

          <button
            type="button"
            onClick={openAddGarmentModal}
            className="px-3.5 py-2 rounded-xl border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100/70 text-[#4338CA] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition"
          >
            <Plus className="w-4 h-4" />
            <span>Add Garment Rates</span>
          </button>

          <button
            type="button"
            onClick={handleSaveAllChanges}
            disabled={savingAll || !dirtySummary.isDirty}
            className="px-4 py-2 rounded-xl bg-[#4F46E5] hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs whitespace-nowrap shrink-0 transition disabled:opacity-45"
          >
            {savingAll ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            <span>{savingAll ? 'Saving...' : 'Save Changes'}</span>
          </button>
        </div>
      </div>

      {/* Store Services Section */}
      <section className="bg-white border border-slate-200/80 rounded-3xl p-5 sm:p-6 shadow-2xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-extrabold text-slate-900">Store Services</h2>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold tabular-nums">
                {enabledCount} Turned On
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200 text-[11px] font-bold tabular-nums">
                {disabledCount} Turned Off
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'ALL', label: `All (${storeServices.length})` },
                  { id: 'ON', label: `Turned On (${enabledCount})` },
                  { id: 'OFF', label: `Turned Off (${disabledCount})` },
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
                Turned-on services appear in Counter Billing; turned-off stay hidden.
              </span>
            </div>
          </div>

          <form onSubmit={handleAddStoreService} className="flex items-center gap-2">
            <input
              type="text"
              value={newServiceName}
              onChange={(e) => setNewServiceName(e.target.value)}
              placeholder="New service name..."
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900 w-44 sm:w-52 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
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
              <span>Add Service</span>
            </button>
          </form>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          {visibleStoreServices.map((svc) => {
            const ServiceIcon = getServiceIcon(svc.name);
            return (
              <div
                key={svc.id}
                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-2.5 transition ${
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
                  <span>{svc.name}</span>
                </span>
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
              </div>
            );
          })}
        </div>
      </section>

      {/* Category Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {categories.map((cat) => {
          const active = selectedCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition ${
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

      {/* Main Split Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 bg-white border border-slate-200/80 rounded-3xl p-5 sm:p-6 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <h2 className="text-sm font-extrabold text-slate-900">
                Garment &amp; Service Price Map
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
                {showOnlyActiveRows ? 'Active Only' : 'All Rows'}
              </button>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-400 tabular-nums">
                {filteredRows.length} items
              </span>
              <button
                type="button"
                onClick={handleResetPrices}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-xs font-semibold inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset ₹0</span>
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
              &ldquo;All Rows&rdquo;, or click &ldquo;Add Garment Rates&rdquo;.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredRows.map((row) => {
                const serviceEnabled = activeServiceNames.has(
                  row.serviceName.toLowerCase(),
                );
                const effectivelyActive = row.isActive && serviceEnabled;

                return (
                  <div
                    key={row.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <GarmentIcon
                        garmentName={row.garmentName}
                        categoryName={row.categoryName}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                          {row.garmentName}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {row.categoryName} → {row.serviceName}
                          {!serviceEnabled ? ' (Service Turned Off)' : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 self-end sm:self-center shrink-0">
                      <div className="relative w-24">
                        <span className="text-xs font-bold text-slate-500 left-2.5 top-1/2 -translate-y-1/2 absolute">
                          ₹
                        </span>
                        <input
                          type="number"
                          min={0}
                          placeholder="0"
                          value={row.basePrice === 0 ? '' : row.basePrice}
                          onChange={(e) => handlePriceChange(row.id, e.target.value)}
                          className="w-full pl-6 pr-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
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
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Card: Billing Rules */}
        <div className="lg:col-span-4 bg-white border border-slate-200/80 rounded-3xl p-5 sm:p-6 shadow-2xs space-y-5 lg:sticky lg:top-20">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-slate-900">Billing Rules</h2>
            <span className="text-[11px] text-slate-400">Saved with Save Changes</span>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">
              Express Priority Fee (₹)
            </label>
            <input
              type="number"
              min={0}
              placeholder="0"
              value={expressFee === '0' ? '' : expressFee}
              onChange={(e) => setExpressFee(e.target.value.replace(/^0+(?=\d)/, ''))}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-bold text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
            />
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900">Delivery Slot Limits</span>
              <span className="text-[11px] font-medium text-slate-400">0 = Unlimited</span>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Max Orders / Day
                </label>
                <input
                  type="number"
                  min={0}
                  placeholder="0 (Unlimited)"
                  value={dailyDeliverySlotLimit === '0' ? '' : dailyDeliverySlotLimit}
                  onChange={(e) =>
                    setDailyDeliverySlotLimit(e.target.value.replace(/^0+(?=\d)/, ''))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Express Slots / Day
                </label>
                <input
                  type="number"
                  min={0}
                  placeholder="0 (Unlimited)"
                  value={dailyExpressSlotLimit === '0' ? '' : dailyExpressSlotLimit}
                  onChange={(e) =>
                    setDailyExpressSlotLimit(e.target.value.replace(/^0+(?=\d)/, ''))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
                />
              </div>
            </div>
            <p className="text-[11px] text-slate-500">
              Controls how many total and Express orders can be booked for the same delivery date on Counter Billing.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-4 space-y-3">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-xs font-bold text-slate-900">Enable GST on Bills</span>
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
                    GST Slab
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
                    Pricing Type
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
                      Incl.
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
                      Excl.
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
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 bg-slate-900 text-white px-4 py-2.5 rounded-2xl shadow-2xl border border-slate-700/80 flex items-center gap-3 text-xs">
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
            <span>Discard</span>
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
            <span>{savingAll ? 'Saving...' : 'Save Changes'}</span>
          </button>
        </div>
      )}

      {/* Add Garment Rates Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-2xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-3xl max-w-xl w-full max-h-[90vh] overflow-visible shadow-2xl flex flex-col">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Add Garment Rates
                </h3>
                <p className="text-xs text-slate-500">
                  Choose category, garment name, and services with their rates (₹)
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
              className="p-6 overflow-y-auto space-y-4 flex-1"
            >
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-800">
                  1. Category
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

              <div ref={garmentPickerRef} className="relative space-y-1.5">
                <label className="block text-xs font-bold text-slate-800">
                  2. Garment Name
                </label>
                <div className="relative flex items-center">
                  {modalGarmentName.trim() && (
                    <div className="left-2.5 absolute pointer-events-none">
                      <GarmentIcon
                        garmentName={modalGarmentName}
                        categoryName={modalCategory}
                        size="sm"
                      />
                    </div>
                  )}
                  <input
                    type="text"
                    required
                    value={modalGarmentName}
                    onFocus={() => setGarmentMenuOpen(true)}
                    onChange={(e) => {
                      setModalGarmentName(e.target.value);
                      setGarmentMenuOpen(true);
                    }}
                    placeholder="Enter or pick garment name"
                    className={`w-full ${
                      modalGarmentName.trim() ? 'pl-14' : 'pl-3.5'
                    } pr-10 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500`}
                  />
                  <button
                    type="button"
                    onClick={() => setGarmentMenuOpen((v) => !v)}
                    aria-label="Toggle garment suggestions"
                    className="p-2 text-slate-400 hover:text-slate-700 absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg"
                  >
                    <ChevronDown
                      className={`w-4 h-4 transition-transform ${
                        garmentMenuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                </div>

                {garmentMenuOpen && filteredGarmentOptions.length > 0 && (
                  <div className="absolute left-0 right-0 top-full mt-1.5 z-30 max-h-56 overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl divide-y divide-slate-100">
                    {filteredGarmentOptions.map((gName) => {
                      const isPicked =
                        modalGarmentName.trim().toLowerCase() === gName.toLowerCase();
                      return (
                        <button
                          key={gName}
                          type="button"
                          onClick={() => {
                            setModalGarmentName(gName);
                            setGarmentMenuOpen(false);
                          }}
                          className={`w-full px-3.5 py-2.5 flex items-center gap-3 text-left text-xs font-semibold transition ${
                            isPicked
                              ? 'bg-indigo-50/80 text-[#4338CA]'
                              : 'text-slate-800 hover:bg-slate-50'
                          }`}
                        >
                          <GarmentIcon
                            garmentName={gName}
                            categoryName={modalCategory}
                            size="sm"
                          />
                          <span className="truncate">{gName}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-800">
                    3. Services &amp; Rates (₹)
                  </label>
                  <span className="text-[11px] font-semibold text-indigo-600 tabular-nums">
                    {modalServiceRows.filter((s) => s.checked).length} selected
                  </span>
                </div>

                <div className="max-h-52 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-2xl">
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
                            {svc.serviceName}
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

              <label className="flex items-center justify-between rounded-2xl border border-slate-200 bg-[#F8FAFC] px-4 py-3 cursor-pointer">
                <span className="text-xs font-bold text-slate-800">
                  Active on Counter Billing
                </span>
                <input
                  type="checkbox"
                  checked={modalActiveInPos}
                  onChange={(e) => setModalActiveInPos(e.target.checked)}
                  className="w-4 h-4 accent-emerald-600 rounded"
                />
              </label>
            </form>

            {/* Bottom-Right Modal Actions */}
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
                form="add-garment-rates-form"
                className="px-5 py-2 rounded-xl bg-[#4F46E5] hover:bg-indigo-700 text-white text-xs font-bold shadow-xs"
              >
                Add Rates
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};