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
  Lock,
  Unlock,
  ScanBarcode,
  Shirt,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/apiClient';
import { UpiQrCode } from '../components/UpiQrCode';
import { GarmentIcon } from '../components/GarmentIcon';

interface PosPageProps {
  tenant: any;
  onOrderCreatedRedirect: (createdOrder: any) => void;
}

interface GarmentPhotoItem {
  url: string;
  note?: string;
}

interface GarmentCatalogDefinition {
  id: string;
  garmentName: string;
  categoryPill: string;
  defaultService: string;
  services: string[];
  baseRate: number;
  isPopular: boolean;
}

interface BillLineItem {
  lineKey: string;
  serviceId: string;
  garmentName: string;
  categoryPill: string;
  serviceName: string;
  unitPrice: number;
  qty: number;
}

const BLOCKED_SERVICE_PATTERNS = [
  'dry clean',
  'rolling & polish',
  'rolling and polish',
  'bridal / wedding care',
  'bridal & wedding care',
  'bridal care',
  'wedding care',
  'stain removal',
  'sanitization & odor removal',
  'sanitization and odor removal',
  'leather & suede care',
  'leather and suede care',
];

const CATEGORY_PILLS = [
  'Popular',
  'Men',
  'Women',
  'Kids',
  'Household',
  'Ethnic Wear',
  'Footwear & Bags',
  'Alterations',
];

const MASTER_GARMENTS: GarmentCatalogDefinition[] = [
  {
    id: 'g-mens-shirt',
    garmentName: "Men's Shirt",
    categoryPill: 'Men',
    defaultService: 'Steam Press',
    services: [
      'Steam Press',
      'Wash & Iron',
      'Wash & Fold',
      'Starch & Finish',
      'Express Steam',
      'Premium Care',
      'Antiseptic Wash',
      'Softener Finish',
    ],
    baseRate: 25,
    isPopular: true,
  },
  {
    id: 'g-trousers-jeans',
    garmentName: 'Trousers / Jeans',
    categoryPill: 'Men',
    defaultService: 'Wash & Iron',
    services: ['Wash & Iron', 'Steam Press', 'Wash & Fold', 'Starch & Finish', 'Softener Finish'],
    baseRate: 100,
    isPopular: true,
  },
  {
    id: 'g-silk-saree',
    garmentName: 'Silk Saree',
    categoryPill: 'Women',
    defaultService: 'Steam Press',
    services: ['Steam Press', 'Wash & Fold', 'Premium Care', 'Softener Finish'],
    baseRate: 300,
    isPopular: true,
  },
  {
    id: 'g-heavy-lehenga',
    garmentName: 'Heavy Lehenga',
    categoryPill: 'Women',
    defaultService: 'Steam Press',
    services: ['Steam Press', 'Wash & Fold', 'Premium Care'],
    baseRate: 650,
    isPopular: true,
  },
  {
    id: 'g-chinos-slacks',
    garmentName: 'Chinos / Slacks',
    categoryPill: 'Men',
    defaultService: 'Wash & Iron',
    services: ['Wash & Iron', 'Steam Press', 'Wash & Fold', 'Starch & Finish'],
    baseRate: 120,
    isPopular: true,
  },
  {
    id: 'g-blazer-jacket',
    garmentName: 'Blazer / Jacket',
    categoryPill: 'Men',
    defaultService: 'Steam Press',
    services: ['Steam Press', 'Wash & Iron', 'Premium Care'],
    baseRate: 220,
    isPopular: true,
  },
  {
    id: 'g-tshirt-polo',
    garmentName: 'T-Shirt / Polo',
    categoryPill: 'Men',
    defaultService: 'Wash & Iron',
    services: ['Wash & Iron', 'Wash & Fold', 'Steam Press', 'Softener Finish'],
    baseRate: 35,
    isPopular: true,
  },
  {
    id: 'g-salwar-kameez',
    garmentName: 'Salwar Kameez',
    categoryPill: 'Women',
    defaultService: 'Steam Press',
    services: ['Steam Press', 'Wash & Iron', 'Starch & Finish', 'Softener Finish'],
    baseRate: 150,
    isPopular: true,
  },
  {
    id: 'g-designer-blouse',
    garmentName: 'Designer Blouse',
    categoryPill: 'Women',
    defaultService: 'Steam Press',
    services: ['Steam Press', 'Wash & Iron', 'Premium Care'],
    baseRate: 80,
    isPopular: false,
  },
  {
    id: 'g-kurta-pyjama',
    garmentName: 'Kurta Pyjama',
    categoryPill: 'Ethnic Wear',
    defaultService: 'Steam Press',
    services: ['Steam Press', 'Wash & Iron', 'Starch & Finish'],
    baseRate: 160,
    isPopular: false,
  },
  {
    id: 'g-kids-uniform',
    garmentName: 'Kids Frock / Uniform',
    categoryPill: 'Kids',
    defaultService: 'Wash & Iron',
    services: ['Wash & Iron', 'Wash & Fold', 'Steam Press', 'Antiseptic Wash'],
    baseRate: 45,
    isPopular: false,
  },
  {
    id: 'g-bedsheet-double',
    garmentName: 'Bed Sheet (Double)',
    categoryPill: 'Household',
    defaultService: 'Wash & Fold',
    services: ['Wash & Fold', 'Wash & Iron', 'Steam Press', 'Antiseptic Wash'],
    baseRate: 140,
    isPopular: false,
  },
  {
    id: 'g-blanket-comforter',
    garmentName: 'Blanket / Comforter',
    categoryPill: 'Household',
    defaultService: 'Wash & Fold',
    services: ['Wash & Fold', 'Steam Press', 'Antiseptic Wash'],
    baseRate: 280,
    isPopular: false,
  },
  {
    id: 'g-sneakers-shoes',
    garmentName: 'Sneakers / Shoes',
    categoryPill: 'Footwear & Bags',
    defaultService: 'Shoe Cleaning',
    services: ['Shoe Cleaning'],
    baseRate: 250,
    isPopular: false,
  },
  {
    id: 'g-handbag-bag',
    garmentName: 'Handbag / Backpack',
    categoryPill: 'Footwear & Bags',
    defaultService: 'Bag Cleaning',
    services: ['Bag Cleaning'],
    baseRate: 200,
    isPopular: false,
  },
  {
    id: 'g-alteration-hem',
    garmentName: 'Hemming & Alterations',
    categoryPill: 'Alterations',
    defaultService: 'Stitching & Alterations',
    services: ['Stitching & Alterations'],
    baseRate: 90,
    isPopular: false,
  },
];

const DEFAULT_SERVICE_PRICES: Record<string, Record<string, number>> = {
  "Men's Shirt": {
    'Steam Press': 25,
    'Wash & Iron': 30,
    'Wash & Fold': 22,
    'Starch & Finish': 32,
    'Express Steam': 40,
    'Premium Care': 55,
    'Antiseptic Wash': 35,
    'Softener Finish': 28,
  },
  'Trousers / Jeans': {
    'Wash & Iron': 100,
    'Steam Press': 45,
    'Wash & Fold': 80,
    'Starch & Finish': 110,
    'Softener Finish': 105,
  },
  'Chinos / Slacks': {
    'Wash & Iron': 120,
    'Steam Press': 45,
    'Wash & Fold': 95,
    'Starch & Finish': 130,
  },
  'T-Shirt / Polo': {
    'Wash & Iron': 35,
    'Wash & Fold': 25,
    'Steam Press': 20,
    'Softener Finish': 38,
  },
};

function isBlockedService(label: string): boolean {
  const clean = (label || '').trim().toLowerCase();
  if (!clean) return false;
  return BLOCKED_SERVICE_PATTERNS.some((b) => clean.includes(b));
}

function sanitizeService(label: string, fallback = 'Steam Press'): string {
  const clean = (label || '').trim();
  if (!clean || isBlockedService(clean)) return fallback;
  return clean;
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

export const PosPage: React.FC<PosPageProps> = ({ tenant, onOrderCreatedRedirect }) => {
  const [services, setServices] = useState<any[]>([]);
  const [storeRates, setStoreRates] = useState<any[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('Popular');

  // Option B: Active Garment + Wrapping Multi-Row Service Radio Strip
  const [activeGarmentId, setActiveGarmentId] = useState<string>(MASTER_GARMENTS[0].id);
  const [lockServiceAcrossGarments, setLockServiceAcrossGarments] = useState<boolean>(false);
  const [lockedServiceName, setLockedServiceName] = useState<string>('Steam Press');

  const [selectedServiceByGarment, setSelectedServiceByGarment] = useState<
    Record<string, string>
  >(() => {
    const initial: Record<string, string> = {};
    for (const g of MASTER_GARMENTS) {
      initial[g.id] = g.defaultService;
    }
    return initial;
  });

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
    return !Number.isNaN(raw) && raw >= 0 ? raw : 40;
  }, [tenant?.expressFee]);

  const [advanceInput, setAdvanceInput] = useState<string>('');
  const [paymentMode, setPaymentMode] = useState<'CASH' | 'UPI'>('CASH');
  const [submitting, setSubmitting] = useState(false);
  const [createdOrderModal, setCreatedOrderModal] = useState<any | null>(null);

  const gstEnabled = Boolean(tenant?.gstEnabled);
  const gstRate = useMemo(() => {
    const raw = Number(tenant?.gstRate);
    return !Number.isNaN(raw) && raw >= 0 ? raw : 18;
  }, [tenant?.gstRate]);
  const gstInclusive = tenant?.gstInclusive !== undefined ? Boolean(tenant.gstInclusive) : true;

  useEffect(() => {
    let active = true;
    setLoadingCatalog(true);

    Promise.all([
      apiFetch('/api/v1/store/services?activeOnly=true').catch(() => []),
      apiFetch('/api/v1/store/catalog-hierarchy').catch(() => null),
    ])
      .then(([svcData, hierarchy]) => {
        if (!active) return;
        const cleanSvcs = (Array.isArray(svcData) ? svcData : []).filter(
          (s: any) => !isBlockedService(s?.serviceType || s?.category || ''),
        );
        const cleanRates = (Array.isArray(hierarchy?.rates) ? hierarchy.rates : []).filter(
          (r: any) => !isBlockedService(r?.serviceName || ''),
        );
        setServices(cleanSvcs);
        setStoreRates(cleanRates);
      })
      .finally(() => {
        if (active) setLoadingCatalog(false);
      });

    return () => {
      active = false;
    };
  }, []);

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
    categoryPill: string,
    serviceName: string,
    fallbackBase: number,
  ): number => {
    const gLower = garmentName.trim().toLowerCase();
    const sLower = serviceName.trim().toLowerCase();
    const cLower = categoryPill.trim().toLowerCase();

    const exactRate = storeRates.find((r) => {
      const rGarment = String(r.garmentTypeName || '').trim().toLowerCase();
      const rService = String(r.serviceName || '').trim().toLowerCase();
      const rCat = String(r.categoryName || '').trim().toLowerCase();
      return (
        rGarment === gLower &&
        rService === sLower &&
        (!rCat || rCat === cLower || cLower === 'popular' || cLower === 'ethnic wear') &&
        Number(r.basePrice) > 0
      );
    });
    if (exactRate) return Number(exactRate.basePrice);

    const exactSvc = services.find((s) => {
      const sGarment = String(s.itemName || s.name || '').trim().toLowerCase();
      const sService = String(s.serviceType || '').trim().toLowerCase();
      return sGarment === gLower && sService === sLower && Number(s.basePrice) > 0;
    });
    if (exactSvc) return Number(exactSvc.basePrice);

    const preset = DEFAULT_SERVICE_PRICES[garmentName]?.[serviceName];
    if (preset) return preset;

    const garmentAnyRate = storeRates.find(
      (r) =>
        String(r.garmentTypeName || '').trim().toLowerCase() === gLower &&
        !isBlockedService(r.serviceName || '') &&
        Number(r.basePrice) > 0,
    );
    if (garmentAnyRate) return Number(garmentAnyRate.basePrice);

    if (sLower.includes('wash & iron')) return Math.round(fallbackBase * 1.15);
    if (sLower.includes('starch')) return Math.round(fallbackBase * 1.25);
    if (sLower.includes('wash & fold')) return Math.max(20, Math.round(fallbackBase * 0.88));
    if (sLower.includes('express')) return Math.round(fallbackBase * 1.5);
    if (sLower.includes('premium')) return Math.round(fallbackBase * 2);
    return fallbackBase;
  };

  const resolveBackendServiceId = (garmentName: string, serviceName: string): string => {
    const gLower = garmentName.trim().toLowerCase();
    const sLower = serviceName.trim().toLowerCase();

    const exact = services.find(
      (s) =>
        String(s.itemName || s.name || '').trim().toLowerCase() === gLower &&
        String(s.serviceType || '').trim().toLowerCase() === sLower,
    );
    if (exact?.id) return exact.id;

    const byGarment = services.find(
      (s) => String(s.itemName || s.name || '').trim().toLowerCase() === gLower,
    );
    if (byGarment?.id) return byGarment.id;

    if (services[0]?.id) return services[0].id;
    return `pos-${gLower.replace(/[^a-z0-9]+/g, '-')}`;
  };

  const getAvailableServicesForGarment = (garment: GarmentCatalogDefinition): string[] => {
    const gLower = garment.garmentName.trim().toLowerCase();
    const configured = storeRates
      .filter(
        (r) =>
          String(r.garmentTypeName || '').trim().toLowerCase() === gLower &&
          r.isActive !== false &&
          !isBlockedService(r.serviceName || ''),
      )
      .map((r) => String(r.serviceName).trim());

    const merged = new Set<string>([
      ...configured,
      ...garment.services.filter((s) => !isBlockedService(s)),
    ]);
    return Array.from(merged);
  };

  const getEffectiveServiceForGarment = (garment: GarmentCatalogDefinition): string => {
    const available = getAvailableServicesForGarment(garment);
    if (lockServiceAcrossGarments && available.includes(lockedServiceName)) {
      return sanitizeService(lockedServiceName);
    }
    const picked = selectedServiceByGarment[garment.id] || garment.defaultService;
    return sanitizeService(
      available.includes(picked) ? picked : available[0] || garment.defaultService,
    );
  };

  const activeGarment = useMemo(() => {
    return MASTER_GARMENTS.find((g) => g.id === activeGarmentId) || MASTER_GARMENTS[0];
  }, [activeGarmentId]);

  const activeGarmentServices = useMemo(() => {
    return getAvailableServicesForGarment(activeGarment);
  }, [activeGarment, storeRates]);

  const activeGarmentService = useMemo(() => {
    return getEffectiveServiceForGarment(activeGarment);
  }, [
    activeGarment,
    lockServiceAcrossGarments,
    lockedServiceName,
    selectedServiceByGarment,
    storeRates,
  ]);

  const visibleGarments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return MASTER_GARMENTS.filter((g) => {
      const catMatch =
        selectedCategory === 'Popular' ? g.isPopular : g.categoryPill === selectedCategory;
      const chosenSvc = getEffectiveServiceForGarment(g);
      const searchMatch =
        !q ||
        g.garmentName.toLowerCase().includes(q) ||
        g.categoryPill.toLowerCase().includes(q) ||
        g.services.some((s) => s.toLowerCase().includes(q)) ||
        chosenSvc.toLowerCase().includes(q);

      return catMatch && searchMatch;
    });
  }, [
    searchQuery,
    selectedCategory,
    selectedServiceByGarment,
    lockServiceAcrossGarments,
    lockedServiceName,
    storeRates,
  ]);

  const handleSelectGarmentTile = (garment: GarmentCatalogDefinition) => {
    setActiveGarmentId(garment.id);
    if (!lockServiceAcrossGarments && !selectedServiceByGarment[garment.id]) {
      setSelectedServiceByGarment((prev) => ({
        ...prev,
        [garment.id]: garment.defaultService,
      }));
    }
  };

  const handleSelectRadioService = (garment: GarmentCatalogDefinition, serviceName: string) => {
    const clean = sanitizeService(serviceName);
    setActiveGarmentId(garment.id);
    setSelectedServiceByGarment((prev) => ({
      ...prev,
      [garment.id]: clean,
    }));
    if (lockServiceAcrossGarments) {
      setLockedServiceName(clean);
    }
  };

  const addGarmentWithService = (
    garment: GarmentCatalogDefinition,
    serviceName: string,
    delta = 1,
  ) => {
    const cleanService = sanitizeService(serviceName);
    const unitPrice = resolveMappedPrice(
      garment.garmentName,
      garment.categoryPill,
      cleanService,
      garment.baseRate,
    );
    const serviceId = resolveBackendServiceId(garment.garmentName, cleanService);
    const lineKey = `${garment.garmentName.toLowerCase()}::${cleanService.toLowerCase()}::${unitPrice}`;

    setCart((prev) => {
      const idx = prev.findIndex((row) => row.lineKey === lineKey);
      if (idx === -1) {
        if (delta <= 0) return prev;
        return [
          ...prev,
          {
            lineKey,
            serviceId,
            garmentName: garment.garmentName,
            categoryPill: garment.categoryPill,
            serviceName: cleanService,
            unitPrice,
            qty: delta,
          },
        ];
      }
      const nextQty = prev[idx].qty + delta;
      if (nextQty <= 0) return prev.filter((_, i) => i !== idx);
      const copy = [...prev];
      copy[idx] = { ...copy[idx], qty: nextQty };
      return copy;
    });
  };

  const getActiveLineQty = (garment: GarmentCatalogDefinition): number => {
    const chosenService = getEffectiveServiceForGarment(garment);
    const unitPrice = resolveMappedPrice(
      garment.garmentName,
      garment.categoryPill,
      chosenService,
      garment.baseRate,
    );
    const lineKey = `${garment.garmentName.toLowerCase()}::${chosenService.toLowerCase()}::${unitPrice}`;
    return cart.find((row) => row.lineKey === lineKey)?.qty || 0;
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

  const activeGarmentRate = resolveMappedPrice(
    activeGarment.garmentName,
    activeGarment.categoryPill,
    activeGarmentService,
    activeGarment.baseRate,
  );

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-7 py-6 space-y-5">
      {/* Page Title */}
      <div>
        <h1 className="text-2xl sm:text-[28px] font-extrabold text-slate-900 tracking-tight">
          Quick Counter Billing
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Fast visual counter billing, rack tracking &amp; WhatsApp receipts
        </p>
      </div>

      {/* Main Split Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT PANE: Quick Garment Catalog (8 cols) */}
        <section className="lg:col-span-8 bg-white border border-slate-200/80 rounded-3xl p-5 sm:p-6 shadow-2xs space-y-4">
          <h2 className="text-base font-extrabold text-slate-900">Quick Garment Catalog</h2>

          {/* Search Bar with Scan Button */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search garments or services... (e.g. shirt, saree)"
                className="w-full pl-10 pr-9 py-2.5 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="p-1 text-slate-400 hover:text-slate-600 absolute right-2.5 top-1/2 -translate-y-1/2"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              title="Quick Barcode / Tag Filter"
              className="p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 shrink-0"
            >
              <ScanBarcode className="w-4 h-4" />
            </button>
          </div>

          {/* Category Filter Pills */}
          <div className="flex flex-wrap items-center gap-2">
            {CATEGORY_PILLS.map((pill) => {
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

          {/* Option B: Active Garment Service Selector Box (Wrapping Multi-Row Radio Pills, Zero Horizontal Scroll) */}
          <div className="rounded-2xl border border-[#C7D2FE] bg-[#F5F7FF] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-white border border-indigo-200 text-indigo-600 flex items-center justify-center">
                  <Shirt className="w-3.5 h-3.5" />
                </span>
                <span className="text-xs sm:text-sm font-extrabold text-slate-900">
                  Active: {activeGarment.garmentName}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setLockServiceAcrossGarments((prev) => {
                      const next = !prev;
                      if (next) setLockedServiceName(activeGarmentService);
                      return next;
                    });
                  }}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition ${
                    lockServiceAcrossGarments
                      ? 'bg-[#4F46E5] text-white border-[#4F46E5]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {lockServiceAcrossGarments ? (
                    <>
                      <Lock className="w-3.5 h-3.5" />
                      <span>Locked: {lockedServiceName}</span>
                    </>
                  ) : (
                    <>
                      <Unlock className="w-3.5 h-3.5" />
                      <span>Lock Service</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    addGarmentWithService(activeGarment, activeGarmentService, 1)
                  }
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-indigo-50 text-slate-800 text-xs font-bold tabular-nums"
                >
                  +1 (₹{activeGarmentRate})
                </button>

                <button
                  type="button"
                  onClick={() =>
                    addGarmentWithService(activeGarment, activeGarmentService, 2)
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-indigo-50 text-slate-800 text-xs font-bold tabular-nums"
                >
                  +2
                </button>
              </div>
            </div>

            {/* Wrapping Radio Pills */}
            <div
              className="flex flex-wrap items-center gap-2"
              role="radiogroup"
              aria-label={`Service options for ${activeGarment.garmentName}`}
            >
              {activeGarmentServices.map((svcName) => {
                const isSelected = activeGarmentService === svcName;
                const priceForSvc = resolveMappedPrice(
                  activeGarment.garmentName,
                  activeGarment.categoryPill,
                  svcName,
                  activeGarment.baseRate,
                );
                return (
                  <label
                    key={svcName}
                    className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-xs font-semibold cursor-pointer transition tabular-nums ${
                      isSelected
                        ? 'bg-[#EEF2FF] text-[#4338CA] border-[#4F46E5] ring-1 ring-[#4F46E5]/30'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
                    }`}
                  >
                    <input
                      type="radio"
                      name="active-garment-service-radio"
                      checked={isSelected}
                      onChange={() => handleSelectRadioService(activeGarment, svcName)}
                      className="accent-[#4F46E5] w-3.5 h-3.5"
                    />
                    <span>{svcName}</span>
                    <span className="font-extrabold text-[#4338CA]">₹{priceForSvc}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* 4-Column Shaded Garment Cards Grid */}
          {loadingCatalog ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <div key={n} className="h-44 rounded-2xl bg-slate-100 animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
              {visibleGarments.map((garment) => {
                const chosenService = getEffectiveServiceForGarment(garment);
                const mappedPrice = resolveMappedPrice(
                  garment.garmentName,
                  garment.categoryPill,
                  chosenService,
                  garment.baseRate,
                );
                const activeQty = getActiveLineQty(garment);
                const isSelectedTile = garment.id === activeGarment.id;

                return (
                  <div
                    key={garment.id}
                    onClick={() => handleSelectGarmentTile(garment)}
                    className={`cursor-pointer rounded-2xl border overflow-hidden flex flex-col justify-between transition bg-white ${
                      isSelectedTile
                        ? 'border-[#4F46E5] ring-2 ring-[#4F46E5]/20 shadow-xs'
                        : 'border-slate-200/90 hover:border-indigo-300'
                    }`}
                  >
                    {/* Top Shaded Artwork Header */}
                    <GarmentIcon
                      garmentName={garment.garmentName}
                      categoryName={garment.categoryPill}
                      size="tile"
                    />

                    {/* Center Garment Info + Bottom Action */}
                    <div className="p-3 text-center space-y-2.5">
                      <div>
                        <p className="text-xs sm:text-[13px] font-extrabold text-slate-900 leading-tight">
                          {garment.garmentName}
                        </p>
                        <p className="text-[11px] font-medium text-slate-500 mt-0.5 tabular-nums">
                          {chosenService} · ₹{mappedPrice}
                        </p>
                      </div>

                      <div onClick={(e) => e.stopPropagation()}>
                        {activeQty > 0 ? (
                          <div className="flex items-center justify-between rounded-xl bg-[#4F46E5] text-white px-3 py-1.5 tabular-nums">
                            <button
                              type="button"
                              onClick={() => addGarmentWithService(garment, chosenService, -1)}
                              className="p-0.5 hover:bg-indigo-700 rounded"
                              aria-label={`Remove one ${garment.garmentName}`}
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="text-xs font-bold">{activeQty}</span>
                            <button
                              type="button"
                              onClick={() => addGarmentWithService(garment, chosenService, 1)}
                              className="p-0.5 hover:bg-indigo-700 rounded"
                              aria-label={`Add one more ${garment.garmentName}`}
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveGarmentId(garment.id);
                              addGarmentWithService(garment, chosenService, 1);
                            }}
                            className="w-full py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-[#4F46E5] hover:text-white hover:border-[#4F46E5] text-slate-700 text-xs font-semibold inline-flex items-center justify-center gap-1 transition"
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
        </section>

        {/* RIGHT PANE: Live Bill & Customer (4 cols) */}
        <form
          onSubmit={handleCreateBill}
          className="lg:col-span-4 bg-white border border-slate-200/80 rounded-3xl p-5 sm:p-6 shadow-2xs space-y-4 lg:sticky lg:top-20"
        >
          <h2 className="text-base font-extrabold text-slate-900">Live Bill &amp; Customer</h2>

          {/* Two-Column Customer Mobile + Customer Name */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Customer Mobile
              </label>
              <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2">
                <Smartphone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <input
                  type="tel"
                  required
                  maxLength={10}
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(normalizePhone(e.target.value))}
                  placeholder="98480 22345"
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
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Customer Name
              </label>
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Raju Gogula"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
              />
            </div>
          </div>

          {/* Added Items */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-600">Added Items</p>
            {cart.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 py-5 px-3 text-center text-xs text-slate-400">
                Select a garment &amp; service on the left to build the bill.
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
                        {row.garmentName} · {row.serviceName}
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

          {/* Collapsible + Add Note / Photo Proof */}
          <div className="rounded-xl border border-slate-200 bg-white">
            <button
              type="button"
              onClick={() => setNotePhotoExpanded((v) => !v)}
              className="w-full px-3.5 py-2 flex items-center justify-between text-xs font-semibold text-slate-700"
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
                  placeholder="Optional garment note (e.g. collar mark, delicate embroidery)"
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

          {/* Delivery Date (Single Horizontal Row, Single Native Calendar Icon) */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">Delivery Date</label>
            <div className="flex items-center gap-1 flex-nowrap overflow-x-auto [&::-webkit-scrollbar]:hidden">
              <button
                type="button"
                onClick={() => applyDeliveryPreset('tom', 1)}
                className={`px-2 py-1.5 rounded-xl border text-[10px] font-semibold whitespace-nowrap shrink-0 transition ${
                  deliveryChip === 'tom'
                    ? 'bg-[#4F46E5] text-white border-[#4F46E5]'
                    : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                Tomorrow (Fast)
              </button>
              <button
                type="button"
                onClick={() => applyDeliveryPreset('+2', 2)}
                className={`px-2 py-1.5 rounded-xl border text-[10px] font-semibold whitespace-nowrap shrink-0 transition ${
                  deliveryChip === '+2'
                    ? 'bg-[#4F46E5] text-white border-[#4F46E5]'
                    : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                +2 Days (Standard, Selected)
              </button>
              <button
                type="button"
                onClick={() => applyDeliveryPreset('+3', 3)}
                className={`px-2 py-1.5 rounded-xl border text-[10px] font-semibold whitespace-nowrap shrink-0 transition ${
                  deliveryChip === '+3'
                    ? 'bg-[#4F46E5] text-white border-[#4F46E5]'
                    : 'bg-white text-slate-700 border-slate-200'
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
                className="px-2 py-1.5 rounded-xl border border-slate-200 bg-white text-[10px] font-medium tabular-nums shrink-0 ml-auto"
              />
            </div>
          </div>

          {/* Express Priority Row */}
          <div className="flex items-center justify-between py-1">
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

          {/* Advance Paid + Quick Chips (₹0, 50%, Full) + CASH/UPI Toggle */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">Advance Paid</label>
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="relative flex-1 min-w-[84px]">
                <span className="text-xs font-bold text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2">
                  ₹
                </span>
                <input
                  type="number"
                  min={0}
                  max={grandTotal}
                  placeholder="0"
                  value={advanceInput}
                  onChange={(e) => setAdvanceInput(e.target.value)}
                  className="w-full pl-6 pr-2 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-900 tabular-nums"
                />
              </div>

              <button
                type="button"
                onClick={() => setAdvanceInput('0')}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 tabular-nums"
              >
                ₹0
              </button>
              <button
                type="button"
                onClick={() => setAdvanceInput(String(Math.round(grandTotal * 0.5)))}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 tabular-nums"
              >
                50%
              </button>
              <button
                type="button"
                onClick={() => setAdvanceInput(String(grandTotal))}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 tabular-nums"
              >
                Full
              </button>

              <div className="inline-flex rounded-xl border border-slate-200 p-0.5 bg-white">
                {(['CASH', 'UPI'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setPaymentMode(mode)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold transition ${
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

          {/* Totals Box */}
          <div className="rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-3.5 space-y-1.5 text-xs tabular-nums">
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
            <div className="flex justify-between text-sm font-extrabold text-slate-900 pt-1">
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

          {/* Dark Primary Submit CTA */}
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

      {/* Order Confirmation Modal */}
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