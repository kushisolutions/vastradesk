import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Minus,
  Smartphone,
  Zap,
  Loader2,
  CheckCircle2,
  ArrowRight,
  Printer,
  MessageCircle,
  ChevronDown,
  ChevronUp,
  Camera,
  ScanBarcode,
  X,
  Check,
} from 'lucide-react';
import { apiFetch } from '../lib/apiClient';
import { UpiQrCode } from '../components/UpiQrCode';
import { GarmentIcon } from '../components/GarmentIcon';

interface PosPageProps {
  tenant: any;
  isActive?: boolean;
  onOrderCreatedRedirect: (createdOrder: any) => void;
}

interface GarmentPhotoItem {
  url: string;
  note?: string;
}

interface CatalogGarment {
  id: string;
  garmentName: string;
  categoryName: string;
  defaultTurnaroundDays: number;
  isPopular: boolean;
}

interface BillLineItem {
  lineKey: string;
  serviceId: string;
  garmentName: string;
  categoryName: string;
  serviceName: string;
  unitPrice: number;
  qty: number;
}

function formatDateInput(daysFromNow: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  return d.toISOString().split('T')[0];
}

function normalizePhone(raw: string): string {
  return (raw || '').replace(/\D/g, '').slice(0, 10);
}

async function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 1200;
        let { width, height } = img;
        if (width > maxSide || height > maxSide) {
          if (width > height) {
            height = Math.round((height * maxSide) / width);
            width = maxSide;
          } else {
            width = Math.round((width * maxSide) / height);
            height = maxSide;
          }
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
        resolve(canvas.toDataURL('image/jpeg', 0.75));
      };
      img.onerror = () => reject(new Error('Could not decode image file.'));
      img.src = String(reader.result || '');
    };
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.readAsDataURL(file);
  });
}

export const PosPage: React.FC<PosPageProps> = ({
  tenant,
  isActive = true,
  onOrderCreatedRedirect,
}) => {
  const [legacyServices, setLegacyServices] = useState<any[]>([]);
  const [hierarchyCategories, setHierarchyCategories] = useState<any[]>([]);
  const [hierarchyGarments, setHierarchyGarments] = useState<any[]>([]);
  const [hierarchyServices, setHierarchyServices] = useState<any[]>([]);
  const [storeRates, setStoreRates] = useState<any[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  const [garmentSearch, setGarmentSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('Popular');

  const [serviceSearch, setServiceSearch] = useState('');
  const [selectedGarmentId, setSelectedGarmentId] = useState<string>('');
  const [selectedServices, setSelectedServices] = useState<string[]>([]);

  // Customer & Live Bill state
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [existingCustomerLabel, setExistingCustomerLabel] = useState<string | null>(null);

  const [cart, setCart] = useState<BillLineItem[]>([]);
  const [notePhotoExpanded, setNotePhotoExpanded] = useState(false);
  const [garmentNote, setGarmentNote] = useState('');
  const [garmentPhotos, setGarmentPhotos] = useState<GarmentPhotoItem[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const [deliveryChip, setDeliveryChip] = useState<'tom' | '+2' | '+3' | 'custom'>('+2');
  const [deliveryDate, setDeliveryDate] = useState<string>(() => formatDateInput(2));

  const [expressEnabled, setExpressEnabled] = useState(false);
  const expressFee = useMemo(() => {
    const raw = Number(tenant?.expressFee);
    return !Number.isNaN(raw) && raw >= 0 ? raw : 0;
  }, [tenant?.expressFee]);

  const [advanceInput, setAdvanceInput] = useState<string>('');
  const [paymentMode, setPaymentMode] = useState<'CASH' | 'UPI'>('CASH');
  const [submitting, setSubmitting] = useState(false);
  const [createdOrderModal, setCreatedOrderModal] = useState<any | null>(null);

  const gstEnabled = Boolean(tenant?.gstEnabled);
  const gstRate = useMemo(() => {
    const raw = Number(tenant?.gstRate);
    return !Number.isNaN(raw) && raw >= 0 ? raw : 0;
  }, [tenant?.gstRate]);
  const gstInclusive = Boolean(tenant?.gstInclusive);

  useEffect(() => {
    if (!isActive) return;
    let active = true;
    setLoadingCatalog(true);

    Promise.all([
      apiFetch('/api/v1/store/services?activeOnly=true').catch(() => []),
      apiFetch('/api/v1/store/catalog-hierarchy').catch(() => null),
    ])
      .then(([svcData, hierarchy]) => {
        if (!active) return;
        setLegacyServices(Array.isArray(svcData) ? svcData : []);
        setHierarchyCategories(Array.isArray(hierarchy?.categories) ? hierarchy.categories : []);
        setHierarchyGarments(Array.isArray(hierarchy?.garmentTypes) ? hierarchy.garmentTypes : []);
        setHierarchyServices(Array.isArray(hierarchy?.services) ? hierarchy.services : []);
        setStoreRates(Array.isArray(hierarchy?.rates) ? hierarchy.rates : []);
      })
      .finally(() => {
        if (active) setLoadingCatalog(false);
      });

    return () => {
      active = false;
    };
  }, [isActive]);

  const catalogGarments: CatalogGarment[] = useMemo(() => {
    const categoryNameById = new Map<string, string>(
      hierarchyCategories.map((c: any) => [String(c.id), String(c.name || '').trim()]),
    );

    const visibleRateGarmentIds = new Set<string>(
      storeRates
        .filter((r: any) => r.isVisibleInPos !== false && r.garmentTypeId)
        .map((r: any) => String(r.garmentTypeId)),
    );

    if (hierarchyGarments.length > 0) {
      const filteredTypes =
        visibleRateGarmentIds.size > 0
          ? hierarchyGarments.filter((gt: any) => visibleRateGarmentIds.has(String(gt.id)))
          : hierarchyGarments;

      const list = (filteredTypes.length > 0 ? filteredTypes : hierarchyGarments).map(
        (gt: any, idx: number): CatalogGarment => ({
          id: String(gt.id),
          garmentName: String(gt.name || '').trim(),
          categoryName:
            categoryNameById.get(String(gt.categoryId)) ||
            String(gt.category?.name || '').trim(),
          defaultTurnaroundDays: Number(gt.defaultTurnaroundDays ?? 2),
          isPopular: idx < 8,
        }),
      );
      if (list.length > 0) return list;
    }

    if (storeRates.length > 0) {
      const seen = new Map<string, CatalogGarment>();
      storeRates
        .filter((r: any) => r.isVisibleInPos !== false)
        .forEach((r: any) => {
          const gName = String(r.garmentTypeName || '').trim();
          const cName = String(r.categoryName || '').trim();
          const key = `${cName.toLowerCase()}::${gName.toLowerCase()}`;
          if (gName && !seen.has(key)) {
            seen.set(key, {
              id: String(r.garmentTypeId || key),
              garmentName: gName,
              categoryName: cName,
              defaultTurnaroundDays: Number(r.defaultTurnaroundDays ?? 2),
              isPopular: seen.size < 8,
            });
          }
        });
      if (seen.size > 0) return Array.from(seen.values());
    }

    if (legacyServices.length > 0) {
      const seen = new Map<string, CatalogGarment>();
      legacyServices.forEach((s: any) => {
        const gName = String(s.itemName || s.name || '').trim();
        const cName = String(s.category || '').trim();
        const key = `${cName.toLowerCase()}::${gName.toLowerCase()}`;
        if (gName && !seen.has(key)) {
          seen.set(key, {
            id: String(s.id || key),
            garmentName: gName,
            categoryName: cName,
            defaultTurnaroundDays: 2,
            isPopular: seen.size < 8,
          });
        }
      });
      if (seen.size > 0) return Array.from(seen.values());
    }

    return [];
  }, [hierarchyCategories, hierarchyGarments, storeRates, legacyServices]);

  const categoryPills: string[] = useMemo(() => {
    const names = new Set<string>(['Popular']);
    if (hierarchyCategories.length > 0) {
      hierarchyCategories.forEach((c: any) => {
        const n = String(c?.name || '').trim();
        if (n) names.add(n);
      });
    } else {
      catalogGarments.forEach((g) => {
        if (g.categoryName) names.add(g.categoryName);
      });
    }
    return Array.from(names);
  }, [hierarchyCategories, catalogGarments]);

  const catalogServices: string[] = useMemo(() => {
    if (storeRates.length > 0) {
      return Array.from(
        new Set<string>(
          storeRates
            .filter((r: any) => r.isVisibleInPos !== false && r?.serviceName)
            .map((r: any) => String(r.serviceName).trim()),
        ),
      );
    }

    const names = new Set<string>();
    hierarchyServices.forEach((s: any) => {
      if (s?.isActive === false) return;
      const n = String(s?.name || '').trim();
      if (n) names.add(n);
    });
    legacyServices.forEach((s: any) => {
      if (s?.isActive === false) return;
      const n = String(s?.serviceType || '').trim();
      if (n) names.add(n);
    });
    return Array.from(names);
  }, [hierarchyServices, storeRates, legacyServices]);

  useEffect(() => {
    const digits = normalizePhone(customerPhone);
    if (digits.length !== 10) {
      setExistingCustomerLabel(null);
      return;
    }

    let cancelled = false;
    apiFetch(`/api/v1/orders/customers/search?q=${digits}`)
      .then((res) => {
        if (cancelled) return;
        const list = Array.isArray(res) ? res : res?.customers || res?.data || [];
        const found = Array.isArray(list) ? list[0] : null;
        if (found?.name) {
          const parts = String(found.name).trim().split(/\s+/);
          const shortName =
            parts.length > 1
              ? `${parts[0]} ${parts[parts.length - 1][0]}.`
              : parts[0];
          setExistingCustomerLabel(`Existing Customer - ${shortName}`);
          if (!customerName.trim()) {
            setCustomerName(found.name);
          }
        } else {
          setExistingCustomerLabel(null);
        }
      })
      .catch(() => {
        if (!cancelled) setExistingCustomerLabel(null);
      });

    return () => {
      cancelled = true;
    };
  }, [customerPhone]);

  const resolveMappedPrice = (
    garmentName: string,
    categoryName: string,
    serviceName: string,
  ): number => {
    const gLower = garmentName.trim().toLowerCase();
    const sLower = serviceName.trim().toLowerCase();
    const cLower = categoryName.trim().toLowerCase();

    const exactRate = storeRates.find((r) => {
      const rGarment = String(r.garmentTypeName || '').trim().toLowerCase();
      const rService = String(r.serviceName || '').trim().toLowerCase();
      const rCat = String(r.categoryName || '').trim().toLowerCase();
      return (
        r.isVisibleInPos !== false &&
        rGarment === gLower &&
        rService === sLower &&
        (!rCat || rCat === cLower)
      );
    });
    if (exactRate) return Number(exactRate.basePrice ?? 0);

    const anyCatRate = storeRates.find((r) => {
      const rGarment = String(r.garmentTypeName || '').trim().toLowerCase();
      const rService = String(r.serviceName || '').trim().toLowerCase();
      return r.isVisibleInPos !== false && rGarment === gLower && rService === sLower;
    });
    if (anyCatRate) return Number(anyCatRate.basePrice ?? 0);

    const exactLegacy = legacyServices.find((s) => {
      const sGarment = String(s.itemName || s.name || '').trim().toLowerCase();
      const sService = String(s.serviceType || '').trim().toLowerCase();
      return sGarment === gLower && sService === sLower;
    });
    if (exactLegacy) return Number(exactLegacy.basePrice ?? 0);

    return 0;
  };

  const resolveBackendServiceId = (garmentName: string, serviceName: string): string => {
    const gLower = garmentName.trim().toLowerCase();
    const sLower = serviceName.trim().toLowerCase();

    const exact = legacyServices.find(
      (s) =>
        String(s.itemName || s.name || '').trim().toLowerCase() === gLower &&
        String(s.serviceType || '').trim().toLowerCase() === sLower,
    );
    if (exact?.id) return exact.id;

    const byGarment = legacyServices.find(
      (s) => String(s.itemName || s.name || '').trim().toLowerCase() === gLower,
    );
    if (byGarment?.id) return byGarment.id;

    if (legacyServices[0]?.id) return legacyServices[0].id;
    return `pos-${gLower.replace(/[^a-z0-9]+/g, '-')}`;
  };

  const selectedGarment = useMemo(() => {
    return catalogGarments.find((g) => g.id === selectedGarmentId) || null;
  }, [catalogGarments, selectedGarmentId]);

  const visibleGarments = useMemo(() => {
    const q = garmentSearch.trim().toLowerCase();
    if (q) {
      const seenNames = new Set<string>();
      return catalogGarments.filter((g) => {
        const matches =
          g.garmentName.toLowerCase().includes(q) ||
          g.categoryName.toLowerCase().includes(q);
        if (!matches) return false;
        const nameKey = g.garmentName.toLowerCase();
        if (seenNames.has(nameKey)) return false;
        seenNames.add(nameKey);
        return true;
      });
    }

    return catalogGarments.filter((g) =>
      selectedCategory === 'Popular' ? g.isPopular : g.categoryName === selectedCategory,
    );
  }, [catalogGarments, garmentSearch, selectedCategory]);

  const visibleServices = useMemo(() => {
    const q = serviceSearch.trim().toLowerCase();
    if (!q) return catalogServices;
    return catalogServices.filter((svc) => svc.toLowerCase().includes(q));
  }, [catalogServices, serviceSearch]);

  const addGarmentWithServices = (
    garment: CatalogGarment,
    serviceNames: string[],
    delta = 1,
  ) => {
    const validServices = serviceNames.map((s) => s.trim()).filter(Boolean);
    if (validServices.length === 0) return;

    setCart((prev) => {
      let next = [...prev];
      for (const svcName of validServices) {
        const unitPrice = resolveMappedPrice(
          garment.garmentName,
          garment.categoryName,
          svcName,
        );
        const serviceId = resolveBackendServiceId(garment.garmentName, svcName);
        const lineKey = `${garment.garmentName.toLowerCase()}::${svcName.toLowerCase()}::${unitPrice}`;

        const idx = next.findIndex((row) => row.lineKey === lineKey);
        if (idx === -1) {
          if (delta > 0) {
            next.push({
              lineKey,
              serviceId,
              garmentName: garment.garmentName,
              categoryName: garment.categoryName,
              serviceName: svcName,
              unitPrice,
              qty: delta,
            });
          }
        } else {
          const nextQty = next[idx].qty + delta;
          if (nextQty <= 0) {
            next.splice(idx, 1);
          } else {
            next[idx] = { ...next[idx], qty: nextQty };
          }
        }
      }
      return next;
    });
  };

  const handleToggleService = (svcName: string) => {
    const clean = svcName.trim();
    if (!clean) return;

    const alreadySelected = selectedServices.includes(clean);
    if (alreadySelected) {
      setSelectedServices((prev) => prev.filter((s) => s !== clean));
      if (selectedGarment) {
        const gLower = selectedGarment.garmentName.toLowerCase();
        const sLower = clean.toLowerCase();
        setCart((prev) =>
          prev.filter(
            (row) =>
              !(
                row.garmentName.toLowerCase() === gLower &&
                row.serviceName.toLowerCase() === sLower
              ),
          ),
        );
      }
    } else {
      setSelectedServices((prev) => [...prev, clean]);
      if (selectedGarment) {
        addGarmentWithServices(selectedGarment, [clean], 1);
      }
    }
  };

  const getGarmentQtyForSelectedServices = (garment: CatalogGarment): number => {
    const gLower = garment.garmentName.toLowerCase();
    if (selectedServices.length === 0) {
      return cart
        .filter((row) => row.garmentName.toLowerCase() === gLower)
        .reduce((sum, row) => sum + row.qty, 0);
    }
    const activeSet = new Set(selectedServices.map((s) => s.toLowerCase()));
    const matching = cart.filter(
      (row) =>
        row.garmentName.toLowerCase() === gLower &&
        activeSet.has(row.serviceName.toLowerCase()),
    );
    if (matching.length === 0) return 0;
    return Math.min(...matching.map((m) => m.qty));
  };

  const getServicesForGarmentAction = (garment: CatalogGarment): string[] => {
    if (selectedServices.length > 0) return selectedServices;
    const gLower = garment.garmentName.toLowerCase();
    const mappedServices = Array.from(
      new Set(
        storeRates
          .filter(
            (r) =>
              String(r.garmentTypeName || '').trim().toLowerCase() === gLower &&
              r.isVisibleInPos !== false &&
              r.serviceName,
          )
          .map((r) => String(r.serviceName).trim()),
      ),
    );
    if (mappedServices.length > 0) return [mappedServices[0]];
    return catalogServices.length > 0 ? [catalogServices[0]] : [];
  };

  const updateCartLineQty = (lineKey: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((row) => (row.lineKey === lineKey ? { ...row, qty: row.qty + delta } : row))
        .filter((row) => row.qty > 0),
    );
  };

  const applyDeliveryPreset = (chip: 'tom' | '+2' | '+3', days: number) => {
    setDeliveryChip(chip);
    setDeliveryDate(formatDateInput(days));
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setUploadingPhoto(true);
    try {
      const processed: GarmentPhotoItem[] = [];
      for (const file of files.slice(0, 6 - garmentPhotos.length)) {
        const url = await compressImageFile(file);
        processed.push({ url, note: garmentNote.trim() || undefined });
      }
      setGarmentPhotos((prev) => [...prev, ...processed].slice(0, 6));
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const totalGarments = cart.reduce((s, r) => s + r.qty, 0);
  const subtotal = cart.reduce((s, r) => s + r.unitPrice * r.qty, 0);
  const appliedExpressFee = expressEnabled && cart.length > 0 ? expressFee : 0;
  const preTaxTotal = subtotal + appliedExpressFee;

  const { gstAmount, grandTotal } = useMemo(() => {
    if (!gstEnabled || gstRate <= 0 || preTaxTotal <= 0) {
      return { gstAmount: 0, grandTotal: preTaxTotal };
    }
    if (gstInclusive) {
      const tax = Math.round(preTaxTotal - preTaxTotal / (1 + gstRate / 100));
      return { gstAmount: tax, grandTotal: Math.round(preTaxTotal) };
    }
    const tax = Math.round((preTaxTotal * gstRate) / 100);
    return { gstAmount: tax, grandTotal: Math.round(preTaxTotal + tax) };
  }, [gstEnabled, gstRate, gstInclusive, preTaxTotal]);

  const advancePaid = Math.min(grandTotal, Math.max(0, Number(advanceInput) || 0));
  const balanceDue = Math.max(0, grandTotal - advancePaid);

  const handleCreateBill = async (e: React.FormEvent) => {
    e.preventDefault();
    const digits = normalizePhone(customerPhone);
    if (digits.length < 10) {
      alert('Please enter a valid 10-digit customer mobile number.');
      return;
    }
    if (!customerName.trim()) {
      alert('Please enter customer name.');
      return;
    }
    if (cart.length === 0) {
      alert('Add at least one garment to create a bill.');
      return;
    }

    setSubmitting(true);
    try {
      const combinedNotes =
        [garmentNote.trim(), expressEnabled ? `Express (+₹${appliedExpressFee})` : '']
          .filter(Boolean)
          .join(' · ') || undefined;

      const res = await apiFetch('/api/v1/orders', {
        method: 'POST',
        body: JSON.stringify({
          customerPhone: digits,
          customerName: customerName.trim(),
          expectedDeliveryAt: new Date(deliveryDate).toISOString(),
          advancePaid,
          advanceMode: paymentMode,
          expressDelivery: expressEnabled,
          expressFee: appliedExpressFee,
          notes: combinedNotes,
          garmentPhotos,
          items: cart.map((row) => ({
            serviceId: row.serviceId,
            quantity: row.qty,
            unitPrice: row.unitPrice,
            itemNotes: `${row.garmentName} · ${row.serviceName}`,
            damagePhotoUrl: garmentPhotos[0]?.url,
          })),
        }),
      });

      const created = res?.order || res;
      setCreatedOrderModal(created);
      setCart([]);
      setCustomerPhone('');
      setCustomerName('');
      setExistingCustomerLabel(null);
      setAdvanceInput('');
      setExpressEnabled(false);
      setGarmentNote('');
      setGarmentPhotos([]);
      setNotePhotoExpanded(false);
    } catch (err: any) {
      alert(err?.message || 'Could not create bill. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-7 py-6 space-y-5">
      <div>
        <h1 className="text-2xl sm:text-[28px] font-extrabold text-slate-900 tracking-tight">
          Counter Billing
        </h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT PANE (8 cols) */}
        <div className="lg:col-span-8 space-y-6">
          {/* Garments */}
          <section className="space-y-3">
            <div className="flex items-center justify-between px-1 min-h-[24px]">
              <h2 className="text-base font-extrabold text-slate-900">Garments</h2>
              {selectedGarment && (
                <span className="text-xs font-semibold text-slate-500">
                  Selected: <strong className="text-slate-900">{selectedGarment.garmentName}</strong>
                </span>
              )}
            </div>

            <div className="bg-white border border-slate-200/80 rounded-3xl p-5 sm:p-6 shadow-2xs space-y-4">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={garmentSearch}
                    onChange={(e) => setGarmentSearch(e.target.value)}
                    placeholder="Search all garments..."
                    className="w-full pl-10 pr-9 py-2.5 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
                  />
                  {garmentSearch && (
                    <button
                      type="button"
                      onClick={() => setGarmentSearch('')}
                      className="p-1 text-slate-400 hover:text-slate-600 absolute right-2.5 top-1/2 -translate-y-1/2"
                      aria-label="Clear garment search"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setGarmentSearch('')}
                  title="Quick Barcode / Tag Filter"
                  className="p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 shrink-0"
                >
                  <ScanBarcode className="w-4 h-4" />
                </button>
              </div>

              {!garmentSearch.trim() ? (
                <div className="flex flex-wrap items-center gap-2">
                  {categoryPills.map((pill) => {
                    const active = selectedCategory === pill;
                    return (
                      <button
                        key={pill}
                        type="button"
                        onClick={() => setSelectedCategory(pill)}
                        className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition border ${
                          active
                            ? 'bg-[#4F46E5] text-white border-[#4F46E5] shadow-2xs'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {pill === 'Popular' ? `★ ${pill}` : pill}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="flex items-center justify-between text-xs text-slate-500 px-1">
                  <span>
                    Showing <strong className="text-slate-900">{visibleGarments.length}</strong>{' '}
                    matching {visibleGarments.length === 1 ? 'garment' : 'garments'} across all categories
                  </span>
                  <button
                    type="button"
                    onClick={() => setGarmentSearch('')}
                    className="text-indigo-600 font-semibold hover:underline"
                  >
                    Reset search
                  </button>
                </div>
              )}

              {loadingCatalog ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                    <div key={n} className="h-40 rounded-2xl bg-slate-100 animate-pulse" />
                  ))}
                </div>
              ) : visibleGarments.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 py-8 px-4 text-center text-xs text-slate-400">
                  {garmentSearch.trim()
                    ? `No garments found matching "${garmentSearch.trim()}".`
                    : 'No garments available in this category.'}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
                  {visibleGarments.map((garment) => {
                    const activeQty = getGarmentQtyForSelectedServices(garment);
                    const isSelectedTile = selectedGarment?.id === garment.id;
                    const actionServices = getServicesForGarmentAction(garment);

                    return (
                      <div
                        key={garment.id}
                        onClick={() => setSelectedGarmentId(garment.id)}
                        className={`cursor-pointer rounded-2xl border overflow-hidden flex flex-col justify-between transition bg-white ${
                          isSelectedTile
                            ? 'border-[#4F46E5] ring-2 ring-[#4F46E5]/20 shadow-xs'
                            : 'border-slate-200/90 hover:border-indigo-300'
                        }`}
                      >
                        <GarmentIcon
                          garmentName={garment.garmentName}
                          categoryName={garment.categoryName}
                          size="tile"
                        />

                        <div className="p-3 text-center space-y-2.5">
                          <p className="text-xs sm:text-[13px] font-extrabold text-slate-900 leading-tight">
                            {garment.garmentName}
                          </p>

                          <div onClick={(e) => e.stopPropagation()}>
                            {activeQty > 0 ? (
                              <div className="flex items-center justify-between rounded-xl bg-[#4F46E5] text-white px-3 py-1.5 tabular-nums">
                                <button
                                  type="button"
                                  onClick={() =>
                                    addGarmentWithServices(garment, actionServices, -1)
                                  }
                                  className="p-0.5 hover:bg-indigo-700 rounded"
                                  aria-label={`Remove one ${garment.garmentName}`}
                                >
                                  <Minus className="w-3.5 h-3.5" />
                                </button>
                                <span className="text-xs font-bold">{activeQty}</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    addGarmentWithServices(garment, actionServices, 1)
                                  }
                                  className="p-0.5 hover:bg-indigo-700 rounded"
                                  aria-label={`Add one more ${garment.garmentName}`}
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={actionServices.length === 0}
                                onClick={() => {
                                  setSelectedGarmentId(garment.id);
                                  addGarmentWithServices(garment, actionServices, 1);
                                }}
                                className="w-full py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-[#4F46E5] hover:text-white hover:border-[#4F46E5] text-slate-700 text-xs font-semibold inline-flex items-center justify-center gap-1 transition disabled:opacity-40"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Add</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* Services (Multi-Select & Unselect) */}
          <section className="space-y-3">
            <div className="flex items-center justify-between px-1 min-h-[24px]">
              <h2 className="text-base font-extrabold text-slate-900">Services</h2>
              {selectedServices.length > 0 && (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-indigo-600 tabular-nums">
                    {selectedServices.length} selected
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedServices([])}
                    className="text-xs font-semibold text-slate-400 hover:text-slate-700 underline"
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200/80 rounded-3xl p-5 sm:p-6 shadow-2xs space-y-4">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={serviceSearch}
                  onChange={(e) => setServiceSearch(e.target.value)}
                  placeholder="Search services..."
                  className="w-full pl-10 pr-9 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
                />
                {serviceSearch && (
                  <button
                    type="button"
                    onClick={() => setServiceSearch('')}
                    className="p-1 text-slate-400 hover:text-slate-600 absolute right-2.5 top-1/2 -translate-y-1/2"
                    aria-label="Clear service search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div
                className="flex flex-wrap items-center gap-2"
                role="group"
                aria-label="Select Services"
              >
                {visibleServices.map((svcName) => {
                  const isSelected = selectedServices.includes(svcName);
                  return (
                    <button
                      key={svcName}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => handleToggleService(svcName)}
                      className={`px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition ${
                        isSelected
                          ? 'bg-[#4F46E5] text-white border-[#4F46E5] shadow-2xs'
                          : 'bg-slate-50/80 text-slate-700 border-slate-200 hover:bg-indigo-50 hover:border-indigo-300 hover:text-[#4338CA]'
                      }`}
                    >
                      {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                      <span>{svcName}</span>
                    </button>
                  );
                })}
                {!loadingCatalog && visibleServices.length === 0 && (
                  <p className="text-xs text-slate-400 py-2">
                    No active services available. Enable services in Services &amp; Pricing.
                  </p>
                )}
              </div>
            </div>
          </section>
        </div>

        {/* RIGHT PANE (4 cols): Aligned Header + Customer Bill */}
        <div className="lg:col-span-4 space-y-3 lg:sticky lg:top-20">
          <div className="flex items-center justify-between px-1 min-h-[24px]">
            <h2 className="text-base font-extrabold text-slate-900">Customer Bill</h2>
          </div>

          <form
            onSubmit={handleCreateBill}
            className="bg-white border border-slate-200/80 rounded-3xl p-5 sm:p-6 shadow-2xs space-y-5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1.5">
                  Customer Mobile
                </label>
                <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2">
                  <Smartphone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <input
                    type="tel"
                    required
                    maxLength={10}
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(normalizePhone(e.target.value))}
                    placeholder="10-digit mobile"
                    className="w-full bg-transparent text-xs font-semibold text-slate-900 tabular-nums focus:outline-none min-w-0"
                  />
                  {existingCustomerLabel && (
                    <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[9px] font-bold whitespace-nowrap shrink-0">
                      {existingCustomerLabel}
                    </span>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1.5">
                  Customer Name
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Customer name"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
                />
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-600">Added Items</p>
              {cart.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 py-5 px-3 text-center text-xs text-slate-400">
                  Select garments and services on the left to add items.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 border-t border-b border-slate-100 max-h-52 overflow-y-auto">
                  {cart.map((row) => (
                    <div
                      key={row.lineKey}
                      className="py-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">
                          {row.garmentName} ({row.serviceName})
                        </p>
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          {row.qty} {row.qty === 1 ? 'pc' : 'pcs'} · ₹{row.unitPrice}
                        </p>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0 tabular-nums">
                        <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-1.5 py-0.5 gap-2">
                          <button
                            type="button"
                            onClick={() => updateCartLineQty(row.lineKey, -1)}
                            className="p-0.5 text-slate-600 hover:text-slate-900"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="text-xs font-bold min-w-[12px] text-center">
                            {row.qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateCartLineQty(row.lineKey, 1)}
                            className="p-0.5 text-slate-600 hover:text-slate-900"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                        <span className="text-xs font-extrabold text-slate-900 w-11 text-right">
                          ₹{row.unitPrice * row.qty}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white">
              <button
                type="button"
                onClick={() => setNotePhotoExpanded((v) => !v)}
                className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-slate-700"
              >
                <span>
                  + Add Note / Photo Proof
                  {garmentPhotos.length > 0 ? ` (${garmentPhotos.length})` : ''}
                </span>
                {notePhotoExpanded ? (
                  <ChevronUp className="w-4 h-4 text-slate-400" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400" />
                )}
              </button>

              {notePhotoExpanded && (
                <div className="px-3.5 pb-3 pt-1 space-y-2 border-t border-slate-100">
                  <input
                    type="text"
                    value={garmentNote}
                    onChange={(e) => setGarmentNote(e.target.value)}
                    placeholder="Optional garment note"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs"
                  />
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      {garmentPhotos.length}/6 photos
                    </span>
                    <label className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer">
                      {uploadingPhoto ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Camera className="w-3.5 h-3.5 text-indigo-600" />
                      )}
                      <span>Photo</span>
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        multiple
                        onChange={handlePhotoSelect}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">Delivery Date</label>
              <div className="flex items-center gap-1.5 flex-nowrap overflow-x-auto [&::-webkit-scrollbar]:hidden">
                <button
                  type="button"
                  onClick={() => applyDeliveryPreset('tom', 1)}
                  className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold whitespace-nowrap shrink-0 transition ${
                    deliveryChip === 'tom'
                      ? 'bg-[#4F46E5] text-white border-[#4F46E5]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  Tomorrow
                </button>
                <button
                  type="button"
                  onClick={() => applyDeliveryPreset('+2', 2)}
                  className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold whitespace-nowrap shrink-0 transition ${
                    deliveryChip === '+2'
                      ? 'bg-[#4F46E5] text-white border-[#4F46E5]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  +2 Days
                </button>
                <button
                  type="button"
                  onClick={() => applyDeliveryPreset('+3', 3)}
                  className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold whitespace-nowrap shrink-0 transition ${
                    deliveryChip === '+3'
                      ? 'bg-[#4F46E5] text-white border-[#4F46E5]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  +3 Days
                </button>
                <input
                  type="date"
                  value={deliveryDate}
                  onChange={(e) => {
                    setDeliveryChip('custom');
                    setDeliveryDate(e.target.value);
                  }}
                  className="w-[108px] px-2 py-1.5 rounded-xl border border-slate-200 bg-white text-[11px] font-medium text-slate-700 tabular-nums shrink-0 ml-auto"
                />
              </div>
            </div>

            <div className="flex items-center justify-between py-0.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 tabular-nums">
                <Zap className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
                Express Priority (+₹{expressFee})
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={expressEnabled}
                onClick={() => setExpressEnabled((v) => !v)}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
                  expressEnabled ? 'bg-[#4F46E5]' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition duration-200 ease-in-out ${
                    expressEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">Advance Paid</label>
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <span className="text-xs font-bold text-slate-500 absolute left-3 top-1/2 -translate-y-1/2">
                    ₹
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={grandTotal}
                    placeholder="0"
                    value={advanceInput}
                    onChange={(e) => setAdvanceInput(e.target.value)}
                    className="w-full pl-7 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
                  />
                </div>

                <div className="inline-flex rounded-xl border border-slate-200 p-0.5 bg-white shrink-0">
                  {(['CASH', 'UPI'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setPaymentMode(mode)}
                      className={`px-3.5 py-1.5 rounded-lg text-[11px] font-bold transition ${
                        paymentMode === mode
                          ? 'bg-[#4F46E5] text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-4 space-y-2 text-xs tabular-nums">
              <div className="flex justify-between text-slate-600">
                <span>Total Garments</span>
                <span className="font-bold text-slate-900">{totalGarments} pcs</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span className="font-bold text-slate-900">₹{subtotal}</span>
              </div>
              {appliedExpressFee > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Express Fee</span>
                  <span className="font-bold text-slate-900">+₹{appliedExpressFee}</span>
                </div>
              )}
              {gstEnabled && (
                <div className="flex justify-between text-slate-600">
                  <span>
                    GST ({gstRate}% {gstInclusive ? 'incl.' : 'excl.'})
                  </span>
                  <span className="font-bold text-slate-900">₹{gstAmount}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-extrabold text-slate-900 pt-1 border-t border-slate-200/70">
                <span>Grand Total</span>
                <span>₹{grandTotal}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Advance Paid</span>
                <span className="font-bold text-slate-900">-₹{advancePaid}</span>
              </div>
              <div className="flex justify-between text-xs font-extrabold text-amber-600 pt-0.5">
                <span>Balance Due</span>
                <span>₹{balanceDue}</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || cart.length === 0}
              className="w-full py-3.5 px-4 rounded-2xl bg-[#161B2E] hover:bg-[#0F1322] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm transition disabled:opacity-50 tabular-nums"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Creating Bill...</span>
                </>
              ) : (
                <>
                  <MessageCircle className="w-4 h-4" />
                  <span>Create Bill &amp; Send WhatsApp Receipt (₹{grandTotal})</span>
                </>
              )}
            </button>
          </form>
        </div>
      </div>

      {createdOrderModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-5">
            <div className="text-center">
              <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-3">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h3 className="text-lg font-bold text-slate-900">
                Order {createdOrderModal.orderNumber} Confirmed
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                WhatsApp receipt queued for {createdOrderModal.customer?.name} (
                {createdOrderModal.customer?.phone})
              </p>
            </div>

            {Number(createdOrderModal.totalAmount) - Number(createdOrderModal.paidAmount) > 0 && (
              <UpiQrCode
                upiId={tenant?.upiId}
                payeeName={tenant?.name || 'VastraDesk Store'}
                amount={
                  Number(createdOrderModal.totalAmount) - Number(createdOrderModal.paidAmount)
                }
                orderNumber={createdOrderModal.orderNumber}
                compact
              />
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => window.open(`/track/${createdOrderModal.publicToken}`, '_blank')}
                className="py-2.5 px-3 rounded-xl border border-slate-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Customer Slip &amp; QR</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = createdOrderModal;
                  setCreatedOrderModal(null);
                  onOrderCreatedRedirect(target);
                }}
                className="py-2.5 px-3 rounded-xl bg-[#4F46E5] hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <span>Orders &amp; Racks</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};