import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Search,
  Star,
  Undo2,
  X,
} from 'lucide-react';
import { apiFetch, clearApiCache } from '../../lib/apiClient';
import { toast } from '../../components/Toast';
import { pickLabel, useLanguage } from '../../lib/useLanguage';
import { tr } from '../../lib/i18n';
import {
  compressImageToDataUrl,
  makeGarmentGroupKey,
  makeRateKey,
  normalizeServiceActive,
  type BillingRulesSnapshot,
  type CatalogCategoryItem,
  type CatalogGarmentTypeItem,
  type CategorySelection,
  type GarmentGroup,
  type ModalServiceRow,
  type PageTab,
  type PendingConfirmTarget,
  type PriceMappingRow,
  type ServiceFilterTab,
  type ServicesPricingPageProps,
  type StoreServiceItem,
} from './types';
import { PriceListTab } from './PriceListTab';
import { StoreServicesTab } from './StoreServicesTab';
import { BillingRulesTab } from './BillingRulesTab';
import { AddGarmentModal } from './AddGarmentModal';
import { ConfirmModals } from './ConfirmModals';

function parseApiRates(rawRateArr: any[], storeScopeKey: string): PriceMappingRow[] {
  const deduped = new Map<string, PriceMappingRow>();
  rawRateArr.forEach((r: any, i: number) => {
    const row: PriceMappingRow = {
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
      isGarmentEnabled:
        r?.isGarmentEnabled !== undefined ? Boolean(r.isGarmentEnabled) : true,
      serviceName: String(r?.serviceName || '').trim(),
      serviceNameTe: r?.serviceNameTe ? String(r.serviceNameTe) : null,
      basePrice: Number(r?.basePrice) || 0,
      isActive:
        r?.isVisibleInPos !== undefined
          ? Boolean(r.isVisibleInPos)
          : Boolean(r?.isActive ?? false),
    };
    if (!row.garmentName || !row.serviceName) return;
    const key = makeRateKey(row.categoryName, row.garmentName, row.serviceName);
    const existing = deduped.get(key);
    if (!existing) {
      deduped.set(key, row);
    } else if (row.basePrice > existing.basePrice || (!existing.isActive && row.isActive)) {
      deduped.set(key, row);
    }
  });
  return Array.from(deduped.values());
}

export const ServicesPricingPage: React.FC<ServicesPricingPageProps> = ({
  tenant,
  onTenantUpdated,
}) => {
  const { lang } = useLanguage();
  const storeScopeKey = String(tenant?.id || tenant?.storeCode || 'default-store');

  // Tabs & toolbar filters
  const [activeTab, setActiveTab] = useState<PageTab>('PRICING');
  const [selectedCategory, setSelectedCategory] = useState<CategorySelection>('POPULAR');
  const [selectedService, setSelectedService] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [pricedOnly, setPricedOnly] = useState(false);
  const [serviceFilterTab, setServiceFilterTab] = useState<ServiceFilterTab>('ALL');

  // Catalog state
  const [categories, setCategories] = useState<CatalogCategoryItem[]>([]);
  const [catalogGarmentTypes, setCatalogGarmentTypes] = useState<CatalogGarmentTypeItem[]>([]);
  const [metaLoadedForStore, setMetaLoadedForStore] = useState<string>('');
  const [storeServices, setStoreServices] = useState<StoreServiceItem[]>([]);
  const [savedServicesSnapshot, setSavedServicesSnapshot] = useState<StoreServiceItem[]>([]);
  const [rows, setRows] = useState<PriceMappingRow[]>([]);
  const [savedRowsSnapshot, setSavedRowsSnapshot] = useState<PriceMappingRow[]>([]);

  // Billing rules state
  const [expressFee, setExpressFee] = useState<string>(() => String(tenant?.expressFee ?? 0));
  const [gstEnabled, setGstEnabled] = useState<boolean>(() => Boolean(tenant?.gstEnabled));
  const [gstRate, setGstRate] = useState<string>(() => String(tenant?.gstRate ?? 18));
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

  // Async & modal state
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [savingAll, setSavingAll] = useState(false);
  const [newServiceName, setNewServiceName] = useState('');
  const [addingService, setAddingService] = useState(false);
  const [updatingGarmentId, setUpdatingGarmentId] = useState<string | null>(null);
  const [deletingServiceId, setDeletingServiceId] = useState<string | null>(null);
  const [deletingRateId, setDeletingRateId] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmTarget>(null);

  const photoUploadInputRef = useRef<HTMLInputElement | null>(null);
  const [photoTargetGarment, setPhotoTargetGarment] = useState<{
    garmentTypeId: string;
    garmentName: string;
  } | null>(null);

  // Add Custom Garment modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [modalCategory, setModalCategory] = useState<string>('');
  const [modalGarmentName, setModalGarmentName] = useState('');
  const [modalGarmentNameTe, setModalGarmentNameTe] = useState('');
  const [modalImageUrl, setModalImageUrl] = useState('');
  const [modalUploadingImage, setModalUploadingImage] = useState(false);
  const [modalIsPopular, setModalIsPopular] = useState(false);
  const [modalActiveInPos, setModalActiveInPos] = useState(true);
  const [modalServiceRows, setModalServiceRows] = useState<ModalServiceRow[]>([]);
  const [savingModalGarment, setSavingModalGarment] = useState(false);

  const didInitCategoryForStoreRef = useRef<string>('');
  const hasRowsRef = useRef(false);
  hasRowsRef.current = rows.length > 0;

  useEffect(() => {
    const nextRules: BillingRulesSnapshot = {
      expressFee: Math.max(0, Number(tenant?.expressFee ?? 0)),
      gstEnabled: Boolean(tenant?.gstEnabled),
      gstRate: Math.max(0, Number(tenant?.gstRate ?? 18)),
      gstInclusive: tenant?.gstInclusive !== undefined ? Boolean(tenant.gstInclusive) : true,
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

      const catMap = new Map<string, CatalogCategoryItem>(apiCats.map((c) => [c.id, c]));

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

  const loadCatalog = useCallback(
    async (opts?: { silent?: boolean; bypassCache?: boolean }) => {
      if (!hasRowsRef.current && !opts?.silent) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }
      try {
        const fetchOpts = opts?.bypassCache ? { bypassCache: true } : undefined;
        const [servicesRaw, ratesRaw, metaRes] = await Promise.all([
          apiFetch('/api/v1/store/services-catalog', fetchOpts),
          apiFetch('/api/v1/store/rates', fetchOpts),
          apiFetch('/api/v1/store/catalog-meta', fetchOpts).catch(() => null),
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
            isCore: s?.isCore !== undefined ? Boolean(s.isCore) : undefined,
            isActive: normalizeServiceActive(s, false),
          }))
          .filter((s: StoreServiceItem) => Boolean(s.name));

        const apiRates = parseApiRates(rawRateArr, storeScopeKey);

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
              isCore: false,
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

        if (didInitCategoryForStoreRef.current !== storeScopeKey) {
          didInitCategoryForStoreRef.current = storeScopeKey;
          const hasAnyPriced = apiRates.some((r) => r.isActive && r.basePrice > 0);
          const hasPopular = apiRates.some((r) => r.isPopular);
          setSelectedCategory(!hasAnyPriced && hasPopular ? 'POPULAR' : 'ALL');
        }
      } catch (err: any) {
        toast.error('Unable to load catalog', err?.message || 'Failed to load store services.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [storeScopeKey, applyCatalogMeta],
  );

  useEffect(() => {
    setSearchQuery('');
    setSelectedService('ALL');
    setPricedOnly(false);
    setServiceFilterTab('ALL');
    void loadCatalog();
  }, [loadCatalog]);

  const activeServices = useMemo(
    () => storeServices.filter((s) => s.isActive),
    [storeServices],
  );
  const disabledServicesCount = storeServices.length - activeServices.length;

  const activeServiceNames = useMemo(
    () => new Set(activeServices.map((s) => s.name.toLowerCase())),
    [activeServices],
  );

  const garmentGroups = useMemo<GarmentGroup[]>(() => {
    const map = new Map<string, GarmentGroup>();
    for (const row of rows) {
      if (row.isGarmentEnabled === false) continue;
      const key = makeGarmentGroupKey(row.categoryName, row.garmentName);
      let group = map.get(key);
      if (!group) {
        group = {
          key,
          garmentTypeId: row.garmentTypeId,
          garmentName: row.garmentName,
          garmentNameTe: row.garmentNameTe,
          garmentSlug: row.garmentSlug,
          imageUrl: row.imageUrl,
          categoryId: row.categoryId,
          categoryName: row.categoryName,
          categoryNameTe: row.categoryNameTe,
          isPopular: Boolean(row.isPopular),
          isGarmentEnabled: true,
          rates: [],
          pricedCount: 0,
        };
        map.set(key, group);
      }
      if (!group.garmentTypeId && row.garmentTypeId) group.garmentTypeId = row.garmentTypeId;
      if (!group.imageUrl && row.imageUrl) group.imageUrl = row.imageUrl;
      if (row.isPopular) group.isPopular = true;
      group.rates.push(row);
      if (
        activeServiceNames.has(row.serviceName.toLowerCase()) &&
        row.isActive &&
        row.basePrice > 0
      ) {
        group.pricedCount += 1;
      }
    }
    return Array.from(map.values());
  }, [rows, activeServiceNames]);

  const categoryHasItems = useMemo(() => {
    const set = new Set<string>();
    const svcFilter = selectedService !== 'ALL' ? selectedService.toLowerCase() : null;
    for (const g of garmentGroups) {
      if (pricedOnly && g.pricedCount === 0) continue;
      const hasRate = g.rates.some((r) => {
        if (!activeServiceNames.has(r.serviceName.toLowerCase())) return false;
        if (svcFilter && r.serviceName.toLowerCase() !== svcFilter) return false;
        if (pricedOnly && r.basePrice <= 0) return false;
        return true;
      });
      if (hasRate) set.add(g.categoryName.toLowerCase());
    }
    return set;
  }, [garmentGroups, activeServiceNames, selectedService, pricedOnly]);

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
        serviceChanges += 1;
      }
    }

    const savedRowMap = new Map(
      savedRowsSnapshot.map((r) => [
        makeRateKey(r.categoryName, r.garmentName, r.serviceName),
        r,
      ]),
    );
    let rateChanges = 0;
    for (const r of rows) {
      const key = makeRateKey(r.categoryName, r.garmentName, r.serviceName);
      const prev = savedRowMap.get(key);
      if (!prev || prev.basePrice !== r.basePrice || prev.isActive !== r.isActive) {
        rateChanges += 1;
      }
    }

    const rulesChanged =
      currentRules.expressFee !== savedRulesSnapshot.expressFee ||
      currentRules.gstEnabled !== savedRulesSnapshot.gstEnabled ||
      currentRules.gstRate !== savedRulesSnapshot.gstRate ||
      currentRules.gstInclusive !== savedRulesSnapshot.gstInclusive ||
      currentRules.dailyExpressSlotLimit !== savedRulesSnapshot.dailyExpressSlotLimit;

    const totalChanges = serviceChanges + rateChanges + (rulesChanged ? 1 : 0);
    const parts: string[] = [];
    if (rateChanges > 0) parts.push(`${rateChanges} price${rateChanges > 1 ? 's' : ''}`);
    if (serviceChanges > 0) parts.push(`${serviceChanges} service${serviceChanges > 1 ? 's' : ''}`);
    if (rulesChanged) parts.push('rules');

    return {
      isDirty: totalChanges > 0,
      totalChanges,
      label: parts.join(', ') || 'Unsaved',
    };
  }, [
    storeServices,
    savedServicesSnapshot,
    rows,
    savedRowsSnapshot,
    currentRules,
    savedRulesSnapshot,
  ]);

  const categoryChoices = useMemo(() => categories.map((c) => c.name), [categories]);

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

  // Handlers
  const handlePriceChange = (rowId: string, val: string) => {
    const cleaned = val.replace(/^0+(?=\d)/, '');
    const numeric = cleaned === '' ? 0 : Math.max(0, Number(cleaned) || 0);
    setRows((prev) =>
      prev.map((r) =>
        r.id === rowId
          ? { ...r, basePrice: numeric, isActive: numeric > 0 ? true : r.isActive }
          : r,
      ),
    );
  };

  const handleAddServiceToGarment = (group: GarmentGroup, service: StoreServiceItem) => {
    const key = makeRateKey(group.categoryName, group.garmentName, service.name);
    const exists = rows.find(
      (r) => makeRateKey(r.categoryName, r.garmentName, r.serviceName) === key,
    );
    if (exists) {
      setRows((prev) =>
        prev.map((r) => (r.id === exists.id ? { ...r, isActive: true } : r)),
      );
      return;
    }

    setRows((prev) => [
      ...prev,
      {
        id: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        isDraftNew: true,
        categoryId: group.categoryId,
        categoryName: group.categoryName,
        categoryNameTe: group.categoryNameTe,
        garmentTypeId: group.garmentTypeId,
        garmentName: group.garmentName,
        garmentNameTe: group.garmentNameTe,
        garmentSlug: group.garmentSlug,
        imageUrl: group.imageUrl,
        isPopular: group.isPopular,
        isGarmentEnabled: true,
        serviceName: service.name,
        serviceNameTe: service.nameTe,
        basePrice: 0,
        isActive: true,
      },
    ]);
  };

  const handleRequestDeleteRow = (row: PriceMappingRow) => {
    if (row.isDraftNew) {
      setRows((prev) => prev.filter((r) => r.id !== row.id));
      return;
    }
    setPendingConfirm({ kind: 'rate', row });
  };

  const handleToggleStoreService = (id: string) => {
    setStoreServices((prev) =>
      prev.map((s) => (s.id === id ? { ...s, isActive: !s.isActive } : s)),
    );
  };

  const handleAddStoreService = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newServiceName.trim();
    if (!clean) return;

    const existing = storeServices.find((s) => s.name.toLowerCase() === clean.toLowerCase());
    if (existing) {
      setStoreServices((prev) =>
        prev.map((s) => (s.id === existing.id ? { ...s, isActive: true } : s)),
      );
      setNewServiceName('');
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
        isCore: false,
        isActive: normalizeServiceActive(created, true),
      };

      setStoreServices((prev) => [...prev, createdItem]);
      setSavedServicesSnapshot((prev) => [...prev, createdItem]);
      setNewServiceName('');
      toast.success(`Added "${clean}"`);
    } catch (err: any) {
      toast.error('Unable to add service', err?.message || 'Failed to add service.');
    } finally {
      setAddingService(false);
    }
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
      const applyUpdate = (list: PriceMappingRow[]) =>
        list.map((r) =>
          r.garmentTypeId === garmentTypeId
            ? {
                ...r,
                ...(patch.isEnabled !== undefined
                  ? { isGarmentEnabled: Boolean(res?.isEnabled ?? patch.isEnabled) }
                  : {}),
                ...(patch.isPopular !== undefined
                  ? { isPopular: Boolean(res?.isPopular ?? patch.isPopular) }
                  : {}),
                ...(patch.customImageUrl !== undefined
                  ? { imageUrl: res?.customImageUrl || patch.customImageUrl }
                  : {}),
              }
            : r,
        );
      setRows(applyUpdate);
      setSavedRowsSnapshot(applyUpdate);
      clearApiCache();
      toast.success(`Updated ${label}`);
    } catch (err: any) {
      toast.error('Update failed', err?.message || 'Could not update garment.');
    } finally {
      setUpdatingGarmentId(null);
    }
  };

  const handleToggleGarmentPopular = (group: GarmentGroup) => {
    if (!group.garmentTypeId) return;
    void handlePatchGarmentMeta(
      group.garmentTypeId,
      { isPopular: !group.isPopular },
      group.garmentName,
    );
  };

  const handleTriggerPhotoUpload = (group: GarmentGroup) => {
    if (!group.garmentTypeId) return;
    setPhotoTargetGarment({
      garmentTypeId: group.garmentTypeId,
      garmentName: group.garmentName,
    });
    photoUploadInputRef.current?.click();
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
        garmentName,
      );
    } catch (err: any) {
      toast.error('Photo upload failed', err?.message || 'Could not upload photo.');
      setUpdatingGarmentId(null);
    } finally {
      setPhotoTargetGarment(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingConfirm) return;

    if (pendingConfirm.kind === 'service') {
      const svc = pendingConfirm.service;
      setDeletingServiceId(svc.id);
      try {
        await apiFetch(`/api/v1/store/services/${svc.id}`, { method: 'DELETE' });
        clearApiCache();
        setStoreServices((prev) => prev.filter((s) => s.id !== svc.id));
        setSavedServicesSnapshot((prev) => prev.filter((s) => s.id !== svc.id));
        setRows((prev) =>
          prev.filter((r) => r.serviceName.toLowerCase() !== svc.name.toLowerCase()),
        );
        setSavedRowsSnapshot((prev) =>
          prev.filter((r) => r.serviceName.toLowerCase() !== svc.name.toLowerCase()),
        );
        if (selectedService.toLowerCase() === svc.name.toLowerCase()) {
          setSelectedService('ALL');
        }
        setPendingConfirm(null);
        toast.success(`Deleted "${svc.name}"`);
      } catch (err: any) {
        toast.error('Delete failed', err?.message || 'Could not delete service.');
      } finally {
        setDeletingServiceId(null);
      }
      return;
    }

    const row = pendingConfirm.row;
    setDeletingRateId(row.id);
    try {
      await apiFetch(`/api/v1/store/rates/${row.id}`, { method: 'DELETE' });
      clearApiCache();
      setRows((prev) => prev.filter((r) => r.id !== row.id));
      setSavedRowsSnapshot((prev) => prev.filter((r) => r.id !== row.id));
      setPendingConfirm(null);
      toast.success(`Removed ${row.serviceName}`);
    } catch (err: any) {
      toast.error('Delete failed', err?.message || 'Could not delete item.');
    } finally {
      setDeletingRateId(null);
    }
  };

  const openAddGarmentModal = () => {
    void ensureCatalogMeta();
    const defaultCat =
      selectedCategory !== 'ALL' && selectedCategory !== 'POPULAR'
        ? selectedCategory
        : categoryChoices[0] || "Men's Wear";
    setModalCategory(defaultCat);
    setModalGarmentName('');
    setModalGarmentNameTe('');
    setModalImageUrl('');
    setModalIsPopular(false);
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

  const handleSaveModalGarmentRates = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanGarment = modalGarmentName.trim();
    if (!cleanGarment) {
      toast.error('Garment required', 'Enter or select a garment name.');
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
      clearApiCache();
      setModalOpen(false);

      if (!dirtySummary.isDirty) {
        await loadCatalog({ silent: true, bypassCache: true });
      } else {
        const freshRatesRaw = await apiFetch('/api/v1/store/rates', { bypassCache: true });
        const freshRates = parseApiRates(
          Array.isArray(freshRatesRaw) ? freshRatesRaw : freshRatesRaw?.rates || [],
          storeScopeKey,
        );
        const targetGroupKey = makeGarmentGroupKey(catLabel, cleanGarment);
        const freshForTarget = freshRates.filter(
          (r) => makeGarmentGroupKey(r.categoryName, r.garmentName) === targetGroupKey,
        );
        const mergeTarget = (prev: PriceMappingRow[]) => {
          const byKey = new Map(
            prev.map((r) => [makeRateKey(r.categoryName, r.garmentName, r.serviceName), r]),
          );
          for (const item of freshForTarget) {
            byKey.set(
              makeRateKey(item.categoryName, item.garmentName, item.serviceName),
              item,
            );
          }
          return Array.from(byKey.values());
        };
        setRows(mergeTarget);
        setSavedRowsSnapshot(mergeTarget);
      }

      setActiveTab('PRICING');
      setSelectedCategory(catLabel);
      setSearchQuery(cleanGarment);
      toast.success(`Saved "${cleanGarment}"`);
    } catch (err: any) {
      toast.error('Save failed', err?.message || 'Could not save garment.');
    } finally {
      setSavingModalGarment(false);
    }
  };

  const handleDiscardChanges = () => {
    setStoreServices(savedServicesSnapshot);
    setRows(savedRowsSnapshot);
    setExpressFee(String(savedRulesSnapshot.expressFee));
    setGstEnabled(savedRulesSnapshot.gstEnabled);
    setGstRate(String(savedRulesSnapshot.gstRate));
    setGstInclusive(savedRulesSnapshot.gstInclusive);
    setDailyExpressSlotLimit(String(savedRulesSnapshot.dailyExpressSlotLimit));
    toast.success('Discarded changes');
  };

  const handleSaveAllChanges = async () => {
    if (savingAll) return;
    setSavingAll(true);

    const hadDraftNewRows = rows.some((r) => r.isDraftNew);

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
      setSavedRulesSnapshot(currentRules);

      if (hadDraftNewRows) {
        await loadCatalog({ silent: true, bypassCache: true });
      } else {
        setSavedRowsSnapshot(rows);
      }

      toast.success('Changes saved');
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

      {/* Block 1: Page Header — Matches OrdersPage & PickupDispatchPage */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h1 className="text-2xl sm:text-[28px] font-extrabold text-slate-900 tracking-tight">
          {lang === 'te' ? 'సేవలు & ధరల పట్టిక' : 'Services & Pricing'}
        </h1>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openAddGarmentModal}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
          >
            <Plus className="w-3.5 h-3.5 text-[#4F46E5]" />
            <span>{tr('Add Garment', lang)}</span>
          </button>

          <button
            type="button"
            onClick={handleSaveAllChanges}
            disabled={savingAll || !dirtySummary.isDirty}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-bold shadow-xs transition disabled:opacity-45"
          >
            {savingAll ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            <span>
              {savingAll
                ? tr('Saving...', lang)
                : dirtySummary.isDirty
                  ? `${tr('Save Changes', lang)} (${dirtySummary.totalChanges})`
                  : tr('Save Changes', lang)}
            </span>
          </button>

          <button
            type="button"
            disabled={loading || refreshing}
            onClick={() => void loadCatalog({ silent: true, bypassCache: true })}
            title="Refresh"
            className="p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 disabled:opacity-60 shrink-0 transition"
          >
            <RefreshCw className={`w-4 h-4 ${loading || refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Block 2: Unified White Tabs & Filters Card — Matches OrdersPage & PickupDispatchPage */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-3 sm:p-3.5 shadow-2xs space-y-3">
        {/* Row 1: 3 Primary Tabs + Contextual Right Input */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div
            role="tablist"
            aria-label="Services and Pricing tabs"
            className="flex items-center gap-1.5 overflow-x-auto pb-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'PRICING'}
              onClick={() => setActiveTab('PRICING')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition tabular-nums inline-flex items-center gap-2 ${
                activeTab === 'PRICING'
                  ? 'bg-[#4F46E5] text-white shadow-2xs'
                  : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span>{lang === 'te' ? 'ధరల పట్టిక' : 'Price List'}</span>
              <span
                className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold leading-none ${
                  activeTab === 'PRICING'
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-200/80 text-slate-600'
                }`}
              >
                {garmentGroups.length}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'SERVICES'}
              onClick={() => setActiveTab('SERVICES')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition tabular-nums inline-flex items-center gap-2 ${
                activeTab === 'SERVICES'
                  ? 'bg-[#4F46E5] text-white shadow-2xs'
                  : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span>{lang === 'te' ? 'సేవలు' : 'Services'}</span>
              <span
                className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold leading-none ${
                  activeTab === 'SERVICES'
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-200/80 text-slate-600'
                }`}
              >
                {activeServices.length}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'RULES'}
              onClick={() => setActiveTab('RULES')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition ${
                activeTab === 'RULES'
                  ? 'bg-[#4F46E5] text-white shadow-2xs'
                  : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              Express &amp; GST
            </button>
          </div>

          {activeTab === 'PRICING' && (
            <div className="relative w-full lg:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={lang === 'te' ? 'వస్త్రం లేదా సేవ వెతకండి...' : 'Search garment or service...'}
                className="w-full pl-9 pr-8 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="p-1 text-slate-400 hover:text-slate-600 absolute right-2 top-1/2 -translate-y-1/2"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {activeTab === 'SERVICES' && (
            <form onSubmit={handleAddStoreService} className="flex items-center gap-2 w-full lg:w-auto">
              <input
                type="text"
                value={newServiceName}
                onChange={(e) => setNewServiceName(e.target.value)}
                placeholder="New service name..."
                className="flex-1 lg:w-56 min-w-0 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
              />
              <button
                type="submit"
                disabled={addingService || !newServiceName.trim()}
                className="px-3.5 py-2 rounded-xl bg-[#161B2E] hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-45 shrink-0 transition"
              >
                {addingService ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                <span>Add</span>
              </button>
            </form>
          )}
        </div>

        {/* Row 2: Sub-Filters inside the same card (Matches OrdersPage) */}
        {activeTab === 'PRICING' && (
          <div className="pt-2.5 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
            <div className="flex items-center gap-1.5 overflow-x-auto sm:flex-wrap pb-0.5">
              <button
                type="button"
                onClick={() => setSelectedCategory('POPULAR')}
                className={`px-3 py-1.5 rounded-full text-xs font-bold border whitespace-nowrap shrink-0 inline-flex items-center gap-1 transition ${
                  selectedCategory === 'POPULAR'
                    ? 'bg-[#161B2E] text-white border-[#161B2E] shadow-2xs'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Star
                  className={`w-3 h-3 ${
                    selectedCategory === 'POPULAR'
                      ? 'fill-amber-300 text-amber-300'
                      : 'fill-amber-400 text-amber-500'
                  }`}
                />
                <span>{lang === 'te' ? 'ప్రముఖమైనవి' : 'Popular'}</span>
              </button>

              <button
                type="button"
                onClick={() => setSelectedCategory('ALL')}
                className={`px-3 py-1.5 rounded-full text-xs font-bold border whitespace-nowrap shrink-0 transition ${
                  selectedCategory === 'ALL'
                    ? 'bg-[#161B2E] text-white border-[#161B2E] shadow-2xs'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {lang === 'te' ? 'అన్నీ' : 'All'}
              </button>

              {categories.map((cat) => {
                const active = selectedCategory === cat.name;
                if (!categoryHasItems.has(cat.name.toLowerCase()) && !active) return null;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.name)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold border whitespace-nowrap shrink-0 transition ${
                      active
                        ? 'bg-[#161B2E] text-white border-[#161B2E] shadow-2xs'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {pickLabel(cat.name, cat.nameTe, lang)}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <select
                aria-label="Filter by service"
                value={selectedService}
                onChange={(e) => setSelectedService(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 bg-[#F8FAFC] text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 max-w-[165px]"
              >
                <option value="ALL">All Services</option>
                {activeServices.map((svc) => (
                  <option key={svc.id} value={svc.name}>
                    {pickLabel(svc.name, svc.nameTe, lang)}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setPricedOnly((v) => !v)}
                className={`px-3 py-1.5 rounded-xl border text-xs font-bold whitespace-nowrap transition ${
                  pricedOnly
                    ? 'bg-[#4F46E5] text-white border-[#4F46E5]'
                    : 'bg-[#F8FAFC] text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                Priced
              </button>
            </div>
          </div>
        )}

        {activeTab === 'SERVICES' && (
          <div className="pt-2.5 border-t border-slate-100 flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {(
              [
                { id: 'ALL', label: `All (${storeServices.length})` },
                { id: 'ON', label: `Active (${activeServices.length})` },
                { id: 'OFF', label: `Inactive (${disabledServicesCount})` },
              ] as const
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setServiceFilterTab(pill.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold border whitespace-nowrap shrink-0 transition tabular-nums ${
                  serviceFilterTab === pill.id
                    ? 'bg-[#161B2E] text-white border-[#161B2E] shadow-2xs'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Block 3: Tab Content */}
      {activeTab === 'PRICING' ? (
        <PriceListTab
          lang={lang}
          loading={loading}
          storeServices={storeServices}
          garmentGroups={garmentGroups}
          activeServiceNames={activeServiceNames}
          selectedCategory={selectedCategory}
          selectedService={selectedService}
          searchQuery={searchQuery}
          pricedOnly={pricedOnly}
          updatingGarmentId={updatingGarmentId}
          deletingRateId={deletingRateId}
          onPriceChange={handlePriceChange}
          onRequestDeleteRow={handleRequestDeleteRow}
          onAddServiceToGarment={handleAddServiceToGarment}
          onToggleGarmentPopular={handleToggleGarmentPopular}
          onTriggerPhotoUpload={handleTriggerPhotoUpload}
          onResetFilters={() => {
            setSelectedCategory('ALL');
            setSelectedService('ALL');
            setSearchQuery('');
            setPricedOnly(false);
          }}
          onOpenAddGarment={openAddGarmentModal}
        />
      ) : activeTab === 'SERVICES' ? (
        <StoreServicesTab
          lang={lang}
          storeServices={storeServices}
          rows={rows}
          filterTab={serviceFilterTab}
          deletingServiceId={deletingServiceId}
          onToggleService={handleToggleStoreService}
          onRequestDeleteService={(service) =>
            setPendingConfirm({ kind: 'service', service })
          }
        />
      ) : (
        <BillingRulesTab
          lang={lang}
          expressFee={expressFee}
          onExpressFeeChange={setExpressFee}
          dailyExpressSlotLimit={dailyExpressSlotLimit}
          onDailyExpressSlotLimitChange={setDailyExpressSlotLimit}
          gstEnabled={gstEnabled}
          onGstEnabledChange={setGstEnabled}
          gstRate={gstRate}
          onGstRateChange={setGstRate}
          gstInclusive={gstInclusive}
          onGstInclusiveChange={setGstInclusive}
        />
      )}

      {/* Floating Unsaved Changes Bar */}
      {dirtySummary.isDirty && (
        <div className="fixed bottom-[calc(4.35rem+env(safe-area-inset-bottom,0px))] lg:bottom-5 inset-x-3 lg:inset-x-auto lg:left-1/2 lg:-translate-x-1/2 z-40 bg-slate-900 text-white px-4 py-2.5 rounded-2xl shadow-2xl border border-slate-700/80 flex items-center justify-between sm:justify-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-amber-300">
            <span className="w-2 h-2 rounded-full bg-amber-400" />
            <span>{dirtySummary.label}</span>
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

      <ConfirmModals
        pendingConfirm={pendingConfirm}
        isBusy={Boolean(deletingServiceId || deletingRateId)}
        onClose={() => setPendingConfirm(null)}
        onConfirm={() => void handleConfirmDelete()}
      />

      <AddGarmentModal
        open={modalOpen}
        lang={lang}
        categoryChoices={categoryChoices}
        modalCategory={modalCategory}
        onCategoryChange={setModalCategory}
        modalGarmentName={modalGarmentName}
        onGarmentNameChange={setModalGarmentName}
        modalGarmentNameTe={modalGarmentNameTe}
        onGarmentNameTeChange={setModalGarmentNameTe}
        modalImageUrl={modalImageUrl}
        onImageUrlChange={setModalImageUrl}
        modalUploadingImage={modalUploadingImage}
        onUploadImage={handleModalImageUpload}
        modalIsPopular={modalIsPopular}
        onIsPopularChange={setModalIsPopular}
        modalActiveInPos={modalActiveInPos}
        onActiveInPosChange={setModalActiveInPos}
        garmentSuggestions={garmentSuggestions}
        modalServiceRows={modalServiceRows}
        onToggleServiceCheck={(serviceName) =>
          setModalServiceRows((prev) =>
            prev.map((m) =>
              m.serviceName === serviceName ? { ...m, checked: !m.checked } : m,
            ),
          )
        }
        onUpdateServicePrice={(serviceName, price) => {
          const cleaned = price.replace(/^0+(?=\d)/, '');
          setModalServiceRows((prev) =>
            prev.map((m) =>
              m.serviceName === serviceName ? { ...m, price: cleaned } : m,
            ),
          );
        }}
        saving={savingModalGarment}
        onClose={() => setModalOpen(false)}
        onSubmit={handleSaveModalGarmentRates}
      />
    </div>
  );
};
