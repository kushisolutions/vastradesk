import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Minus,
  Trash2,
  User,
  Phone,
  Calendar,
  Zap,
  Loader2,
  CheckCircle2,
  ArrowRight,
  Printer,
  Sparkles,
  RotateCcw,
  Camera,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/apiClient';
import { UpiQrCode } from '../components/UpiQrCode';

interface PosPageProps {
  tenant: any;
  onOrderCreatedRedirect: (createdOrder: any) => void;
}

interface GarmentPhotoItem {
  url: string;
  note?: string;
}

const FOUR_LEVEL_MASTER: Array<{
  category: string;
  types: Array<{
    garmentType: string;
    turnaroundDays: number;
    services: string[];
  }>;
}> = [
  {
    category: "Men's Wear",
    types: [
      {
        garmentType: 'Shirt / T-Shirt',
        turnaroundDays: 2,
        services: ['Wash & Iron', 'Wash & Fold', 'Steam Iron', 'Regular Iron', 'Starch & Finish'],
      },
      {
        garmentType: 'Formal Shirt',
        turnaroundDays: 2,
        services: ['Dry Clean', 'Wash & Iron', 'Steam Iron', 'Starch & Finish'],
      },
      {
        garmentType: 'Trousers / Jeans',
        turnaroundDays: 2,
        services: ['Dry Clean', 'Wash & Iron', 'Wash & Fold', 'Steam Iron', 'Regular Iron'],
      },
      {
        garmentType: '2-Piece Suit',
        turnaroundDays: 3,
        services: ['Dry Clean', 'Steam Iron', 'Stain Removal'],
      },
      {
        garmentType: '3-Piece Tuxedo',
        turnaroundDays: 4,
        services: ['Dry Clean', 'Steam Iron', 'Stain Removal'],
      },
      {
        garmentType: 'Blazer / Coat',
        turnaroundDays: 3,
        services: ['Dry Clean', 'Steam Iron', 'Stain Removal'],
      },
      {
        garmentType: 'Kurta Pyjama',
        turnaroundDays: 2,
        services: ['Dry Clean', 'Wash & Iron', 'Steam Iron', 'Starch & Finish'],
      },
      {
        garmentType: 'Sherwani / Indo-Western',
        turnaroundDays: 4,
        services: ['Dry Clean', 'Bridal / Wedding Care', 'Steam Iron'],
      },
      {
        garmentType: 'Jacket / Hoodie',
        turnaroundDays: 3,
        services: ['Dry Clean', 'Wash & Fold', 'Sanitization & Odor Removal'],
      },
    ],
  },
  {
    category: "Women's Wear",
    types: [
      {
        garmentType: 'Silk Saree',
        turnaroundDays: 3,
        services: ['Dry Clean', 'Rolling & Polish', 'Steam Iron', 'Stain Removal'],
      },
      {
        garmentType: 'Banarasi / Kanjeevaram Saree',
        turnaroundDays: 4,
        services: ['Dry Clean', 'Rolling & Polish', 'Bridal / Wedding Care'],
      },
      {
        garmentType: 'Georgette / Chiffon Saree',
        turnaroundDays: 2,
        services: ['Dry Clean', 'Steam Iron', 'Wash & Iron'],
      },
      {
        garmentType: 'Heavy Lehenga',
        turnaroundDays: 4,
        services: ['Dry Clean', 'Bridal / Wedding Care', 'Steam Iron'],
      },
      {
        garmentType: 'Bridal Lehenga',
        turnaroundDays: 5,
        services: ['Bridal / Wedding Care', 'Dry Clean', 'Stain Removal'],
      },
      {
        garmentType: 'Salwar Kameez / Kurti',
        turnaroundDays: 2,
        services: ['Dry Clean', 'Wash & Iron', 'Steam Iron', 'Starch & Finish'],
      },
      {
        garmentType: 'Gown / Evening Dress',
        turnaroundDays: 3,
        services: ['Dry Clean', 'Steam Iron', 'Stain Removal'],
      },
      {
        garmentType: 'Designer Blouse',
        turnaroundDays: 2,
        services: ['Dry Clean', 'Steam Iron', 'Bridal / Wedding Care'],
      },
    ],
  },
  {
    category: 'Kids Wear',
    types: [
      {
        garmentType: 'Kids Shirt / Frock',
        turnaroundDays: 2,
        services: ['Wash & Iron', 'Wash & Fold', 'Dry Clean', 'Steam Iron'],
      },
      {
        garmentType: 'Kids Suit / Ethnic Wear',
        turnaroundDays: 3,
        services: ['Dry Clean', 'Steam Iron', 'Wash & Iron'],
      },
      {
        garmentType: 'School Uniform',
        turnaroundDays: 2,
        services: ['Wash & Iron', 'Wash & Fold', 'Steam Iron', 'Regular Iron'],
      },
      {
        garmentType: 'Kids Blanket / Hooded Towel',
        turnaroundDays: 2,
        services: ['Wash & Fold', 'Dry Clean', 'Sanitization & Odor Removal'],
      },
    ],
  },
  {
    category: 'Household & Linen',
    types: [
      {
        garmentType: 'Bedsheet',
        turnaroundDays: 2,
        services: ['Wash & Iron', 'Wash & Fold', 'Dry Clean', 'Steam Iron'],
      },
      {
        garmentType: 'Double Blanket',
        turnaroundDays: 3,
        services: ['Dry Clean', 'Wash & Fold', 'Sanitization & Odor Removal'],
      },
      {
        garmentType: 'Single Blanket',
        turnaroundDays: 3,
        services: ['Dry Clean', 'Wash & Fold', 'Sanitization & Odor Removal'],
      },
      {
        garmentType: 'Comforter / Duvet',
        turnaroundDays: 3,
        services: ['Dry Clean', 'Wash & Fold', 'Sanitization & Odor Removal'],
      },
      {
        garmentType: 'Curtain (Per Panel)',
        turnaroundDays: 3,
        services: ['Dry Clean', 'Wash & Iron', 'Steam Iron'],
      },
      {
        garmentType: 'Pillow / Cushion Cover',
        turnaroundDays: 2,
        services: ['Wash & Fold', 'Wash & Iron', 'Dry Clean'],
      },
      {
        garmentType: 'Carpet / Rug',
        turnaroundDays: 5,
        services: ['Dry Clean', 'Sanitization & Odor Removal', 'Stain Removal'],
      },
    ],
  },
  {
    category: 'Premium & Specialty Care',
    types: [
      {
        garmentType: 'Bridal / Wedding Couture',
        turnaroundDays: 5,
        services: ['Bridal / Wedding Care', 'Dry Clean', 'Steam Iron'],
      },
      {
        garmentType: 'Leather Jacket',
        turnaroundDays: 5,
        services: ['Leather & Suede Care', 'Sanitization & Odor Removal'],
      },
      {
        garmentType: 'Suede Coat',
        turnaroundDays: 5,
        services: ['Leather & Suede Care', 'Stain Removal'],
      },
      {
        garmentType: 'Cashmere / Wool Shawl',
        turnaroundDays: 4,
        services: ['Dry Clean', 'Bridal / Wedding Care', 'Sanitization & Odor Removal'],
      },
    ],
  },
  {
    category: 'Footwear & Bags',
    types: [
      {
        garmentType: 'Sneakers / Shoes',
        turnaroundDays: 3,
        services: ['Shoe Cleaning', 'Sanitization & Odor Removal'],
      },
      {
        garmentType: 'Leather Shoes / Loafers',
        turnaroundDays: 3,
        services: ['Shoe Cleaning', 'Leather & Suede Care'],
      },
      {
        garmentType: 'Suede / Leather Boots',
        turnaroundDays: 4,
        services: ['Leather & Suede Care', 'Shoe Cleaning'],
      },
      {
        garmentType: 'Handbag / Tote',
        turnaroundDays: 3,
        services: ['Bag Cleaning', 'Leather & Suede Care'],
      },
      {
        garmentType: 'Backpack / Duffel Bag',
        turnaroundDays: 3,
        services: ['Bag Cleaning', 'Wash & Fold', 'Sanitization & Odor Removal'],
      },
    ],
  },
  {
    category: 'Alterations & Repairs',
    types: [
      {
        garmentType: 'Trousers / Jeans',
        turnaroundDays: 2,
        services: ['Stitching & Alterations'],
      },
      {
        garmentType: 'Shirt',
        turnaroundDays: 2,
        services: ['Stitching & Alterations'],
      },
      {
        garmentType: 'Saree / Blouse / Lehenga',
        turnaroundDays: 3,
        services: ['Stitching & Alterations', 'Bridal / Wedding Care'],
      },
    ],
  },
  {
    category: 'Convenience & Add-ons',
    types: [
      {
        garmentType: 'Express Turnaround',
        turnaroundDays: 1,
        services: ['Express Priority'],
      },
    ],
  },
];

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
  const [loadingServices, setLoadingServices] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  // Level 1 -> Level 2 -> Level 3 -> Level 4 (Shop-Specific Pricing)
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [selectedGarmentType, setSelectedGarmentType] = useState<string>('');
  const [selectedServiceName, setSelectedServiceName] = useState<string>('');
  const [customRateInput, setCustomRateInput] = useState<string>('0');

  // Cart & Order state
  const [cart, setCart] = useState<
    Array<{
      key: string;
      serviceId: string;
      name: string;
      category: string;
      serviceType: string;
      unitPrice: number;
      quantity: number;
      itemNotes?: string;
    }>
  >([]);
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [expressDelivery, setExpressDelivery] = useState(false);
  const [expectedDate, setExpectedDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 2);
    return d.toISOString().split('T')[0];
  });
  const [advancePaid, setAdvancePaid] = useState<string>('');
  const [advanceMode, setAdvanceMode] = useState<'CASH' | 'UPI'>('CASH');
  const [garmentPhotos, setGarmentPhotos] = useState<GarmentPhotoItem[]>([]);
  const [photoNote, setPhotoNote] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Instant Counter Receipt & UPI QR Modal after creating order
  const [createdOrderModal, setCreatedOrderModal] = useState<any | null>(null);

  const flatExpressCharge = useMemo(() => {
    const raw = Number(tenant?.expressFee);
    if (!Number.isNaN(raw) && raw >= 0) return raw;
    return 40;
  }, [tenant?.expressFee]);

  const gstEnabled = Boolean(tenant?.gstEnabled);
  const gstRate = useMemo(() => {
    const raw = Number(tenant?.gstRate);
    return !Number.isNaN(raw) && raw >= 0 ? raw : 18;
  }, [tenant?.gstRate]);
  const gstInclusive = Boolean(tenant?.gstInclusive);

  useEffect(() => {
    let active = true;
    setLoadingServices(true);

    Promise.all([
      apiFetch('/api/v1/store/services?activeOnly=true').catch(() => []),
      apiFetch('/api/v1/store/catalog-hierarchy').catch(() => null),
    ])
      .then(([svcData, hierarchy]) => {
        if (!active) return;
        setServices(Array.isArray(svcData) ? svcData : []);
        setStoreRates(Array.isArray(hierarchy?.rates) ? hierarchy.rates : []);
      })
      .finally(() => {
        if (active) setLoadingServices(false);
      });

    return () => {
      active = false;
    };
  }, []);

  // Auto-lookup existing customer when 10 digits typed
  useEffect(() => {
    const digits = customerPhone.replace(/\D/g, '');
    if (digits.length === 10) {
      apiFetch(`/api/v1/orders/customers/search?q=${digits}`)
        .then((list) => {
          const arr = Array.isArray(list) ? list : list?.customers || list?.data || [];
          if (arr.length > 0 && !customerName.trim()) {
            setCustomerName(arr[0].name);
          }
        })
        .catch(() => {});
    }
  }, [customerPhone]);

  // Level 1 options: Garment Category
  const categoryOptions = useMemo(() => {
    const masterCats = FOUR_LEVEL_MASTER.map((m) => m.category);
    const rateCats = storeRates.map((r) => (r.categoryName || '').trim()).filter(Boolean);
    const svcCats = services.map((s) => (s.category || '').trim()).filter(Boolean);
    return Array.from(new Set([...masterCats, ...rateCats, ...svcCats]));
  }, [storeRates, services]);

  // Level 2 options: Garment Type
  const garmentTypeOptions = useMemo(() => {
    const list: string[] = [];
    if (selectedCategory) {
      const matchMaster = FOUR_LEVEL_MASTER.find(
        (m) => m.category.toLowerCase() === selectedCategory.toLowerCase(),
      );
      if (matchMaster) {
        list.push(...matchMaster.types.map((t) => t.garmentType));
      }
      storeRates
        .filter((r) => (r.categoryName || '').toLowerCase() === selectedCategory.toLowerCase())
        .forEach((r) => {
          if (r.garmentTypeName) list.push(r.garmentTypeName);
        });
      services
        .filter((s) => (s.category || '').toLowerCase() === selectedCategory.toLowerCase())
        .forEach((s) => {
          const nm = (s.itemName || s.name || '').trim();
          if (nm) list.push(nm);
        });
    } else {
      FOUR_LEVEL_MASTER.forEach((m) => m.types.forEach((t) => list.push(t.garmentType)));
      storeRates.forEach((r) => {
        if (r.garmentTypeName) list.push(r.garmentTypeName);
      });
      services.forEach((s) => {
        const nm = (s.itemName || s.name || '').trim();
        if (nm) list.push(nm);
      });
    }
    return Array.from(new Set(list));
  }, [selectedCategory, storeRates, services]);

  // Level 3 options: Garment Service
  const garmentServiceOptions = useMemo(() => {
    const list: string[] = [];
    for (const catEntry of FOUR_LEVEL_MASTER) {
      if (
        selectedCategory &&
        catEntry.category.toLowerCase() !== selectedCategory.toLowerCase()
      ) {
        continue;
      }
      for (const typeEntry of catEntry.types) {
        if (
          selectedGarmentType &&
          typeEntry.garmentType.toLowerCase() !== selectedGarmentType.toLowerCase()
        ) {
          continue;
        }
        list.push(...typeEntry.services);
      }
    }

    storeRates.forEach((r) => {
      const catMatch =
        !selectedCategory ||
        (r.categoryName || '').toLowerCase() === selectedCategory.toLowerCase();
      const typeMatch =
        !selectedGarmentType ||
        (r.garmentTypeName || '').toLowerCase() === selectedGarmentType.toLowerCase();
      if (catMatch && typeMatch && r.serviceName) {
        list.push(r.serviceName);
      }
    });

    services.forEach((s) => {
      const catMatch =
        !selectedCategory ||
        (s.category || '').toLowerCase() === selectedCategory.toLowerCase();
      const typeMatch =
        !selectedGarmentType ||
        (s.itemName || s.name || '').toLowerCase() === selectedGarmentType.toLowerCase();
      if (catMatch && typeMatch && s.serviceType) {
        list.push(s.serviceType);
      }
    });

    return Array.from(new Set(list));
  }, [selectedCategory, selectedGarmentType, storeRates, services]);

  // Level 4: Resolve shop-specific pricing for the chosen combination
  const resolvedShopRate = useMemo(() => {
    const matchedRateRow = storeRates.find((r) => {
      const catOk =
        !selectedCategory ||
        (r.categoryName || '').toLowerCase() === selectedCategory.toLowerCase();
      const typeOk =
        !selectedGarmentType ||
        (r.garmentTypeName || '').toLowerCase() === selectedGarmentType.toLowerCase();
      const svcOk =
        !selectedServiceName ||
        (r.serviceName || '').toLowerCase() === selectedServiceName.toLowerCase();
      return catOk && typeOk && svcOk;
    });

    if (matchedRateRow !== undefined) {
      return Number(matchedRateRow.basePrice ?? 0);
    }

    const matchedSvc = services.find((s) => {
      const typeOk =
        !selectedGarmentType ||
        (s.itemName || s.name || '').toLowerCase() === selectedGarmentType.toLowerCase();
      const svcOk =
        !selectedServiceName ||
        (s.serviceType || '').toLowerCase() === selectedServiceName.toLowerCase();
      return typeOk && svcOk;
    });

    return matchedSvc ? Number(matchedSvc.basePrice ?? 0) : 0;
  }, [selectedCategory, selectedGarmentType, selectedServiceName, storeRates, services]);

  useEffect(() => {
    setCustomRateInput(String(resolvedShopRate));
  }, [resolvedShopRate]);

  const resolveBackendServiceId = (
    itemLabel: string,
    svcLabel: string,
    catLabel: string,
  ): string | null => {
    const exact = services.find(
      (s) =>
        (s.itemName || s.name || '').toLowerCase() === itemLabel.toLowerCase() &&
        (!svcLabel || (s.serviceType || '').toLowerCase() === svcLabel.toLowerCase()),
    );
    if (exact) return exact.id;

    const byItem = services.find(
      (s) => (s.itemName || s.name || '').toLowerCase() === itemLabel.toLowerCase(),
    );
    if (byItem) return byItem.id;

    const byCat = services.find(
      (s) => catLabel && (s.category || '').toLowerCase() === catLabel.toLowerCase(),
    );
    if (byCat) return byCat.id;

    return services[0]?.id || null;
  };

  const addItemToCart = (payload: {
    serviceId: string;
    name: string;
    category: string;
    serviceType: string;
    unitPrice: number;
  }) => {
    const unitPrice = Math.max(0, Number(payload.unitPrice || 0));
    const itemKey = `${payload.serviceId}::${payload.name}::${payload.serviceType}::${unitPrice}`;

    setCart((prev) => {
      const idx = prev.findIndex((i) => i.key === itemKey);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantity: copy[idx].quantity + 1 };
        return copy;
      }
      return [
        ...prev,
        {
          key: itemKey,
          serviceId: payload.serviceId,
          name: payload.name,
          category: payload.category,
          serviceType: payload.serviceType,
          unitPrice,
          quantity: 1,
        },
      ];
    });
  };

  const handleAddFromFourLevel = () => {
    if (!selectedGarmentType) {
      alert('Please select a Garment Type first.');
      return;
    }
    const serviceId = resolveBackendServiceId(
      selectedGarmentType,
      selectedServiceName,
      selectedCategory,
    );
    if (!serviceId) {
      alert('No service item is configured yet in Services & Pricing.');
      return;
    }
    const rateNum = Math.max(0, Number(customRateInput || 0));
    addItemToCart({
      serviceId,
      name: selectedGarmentType,
      category: selectedCategory || "Men's Wear",
      serviceType: selectedServiceName || 'Dry Clean',
      unitPrice: rateNum,
    });
  };

  const updateQty = (key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.key === key ? { ...item, quantity: Math.max(0, item.quantity + delta) } : item,
        )
        .filter((item) => item.quantity > 0),
    );
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setUploadingPhoto(true);
    try {
      const processed: GarmentPhotoItem[] = [];
      for (const file of files.slice(0, 6 - garmentPhotos.length)) {
        const dataUrl = await compressImageFile(file);
        processed.push({
          url: dataUrl,
          note: photoNote.trim() || undefined,
        });
      }
      setGarmentPhotos((prev) => [...prev, ...processed].slice(0, 6));
      setPhotoNote('');
    } catch (err: any) {
      alert(err?.message || 'Could not process garment image.');
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const removePhoto = (index: number) => {
    setGarmentPhotos((prev) => prev.filter((_, idx) => idx !== index));
  };

  const totalPieces = cart.reduce((s, i) => s + i.quantity, 0);
  const itemsSubtotal = cart.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
  const expressAmount = expressDelivery && cart.length > 0 ? flatExpressCharge : 0;
  const preTaxTotal = itemsSubtotal + expressAmount;

  const { gstAmount, grandTotal } = useMemo(() => {
    if (!gstEnabled || gstRate <= 0 || preTaxTotal <= 0) {
      return { gstAmount: 0, grandTotal: preTaxTotal };
    }
    if (gstInclusive) {
      const tax = Number((preTaxTotal - preTaxTotal / (1 + gstRate / 100)).toFixed(2));
      return { gstAmount: tax, grandTotal: Number(preTaxTotal.toFixed(2)) };
    }
    const tax = Number(((preTaxTotal * gstRate) / 100).toFixed(2));
    return { gstAmount: tax, grandTotal: Number((preTaxTotal + tax).toFixed(2)) };
  }, [gstEnabled, gstRate, gstInclusive, preTaxTotal]);

  const advanceNum = Math.min(grandTotal, Math.max(0, Number(advancePaid || 0)));
  const balanceDue = Math.max(0, Number((grandTotal - advanceNum).toFixed(2)));

  const filteredServices = services.filter((s) => {
    const matchesCategory =
      !selectedCategory ||
      (s.category || '').toLowerCase() === selectedCategory.toLowerCase();
    const matchesType =
      !selectedGarmentType ||
      (s.itemName || s.name || '').toLowerCase().includes(selectedGarmentType.toLowerCase()) ||
      selectedGarmentType.toLowerCase().includes((s.itemName || s.name || '').toLowerCase());
    const matchesService =
      !selectedServiceName ||
      (s.serviceType || '').toLowerCase().includes(selectedServiceName.toLowerCase()) ||
      selectedServiceName.toLowerCase().includes((s.serviceType || '').toLowerCase());
    const matchesSearch = `${s.itemName || s.name || ''} ${s.serviceType || s.category || ''}`
      .toLowerCase()
      .includes(searchTerm.toLowerCase());

    return matchesCategory && matchesType && matchesService && matchesSearch;
  });

  const hasFilters = Boolean(selectedCategory || selectedGarmentType || selectedServiceName);

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    const digits = customerPhone.replace(/\D/g, '').slice(-10);
    if (digits.length < 10) {
      alert('Please enter a valid 10-digit customer mobile number.');
      return;
    }
    if (!customerName.trim()) {
      alert('Please enter the customer name.');
      return;
    }
    if (cart.length === 0) {
      alert('Select at least one garment item to create an order.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch('/api/v1/orders', {
        method: 'POST',
        body: JSON.stringify({
          customerPhone: digits,
          customerName: customerName.trim(),
          expectedDeliveryAt: new Date(expectedDate).toISOString(),
          advancePaid: advanceNum,
          advanceMode,
          expressDelivery,
          expressFee: expressAmount,
          garmentPhotos,
          items: cart.map((c) => ({
            serviceId: c.serviceId,
            quantity: c.quantity,
            unitPrice: c.unitPrice,
            itemNotes: expressDelivery
              ? `${c.serviceType} · Express (+₹${flatExpressCharge})`
              : c.serviceType,
            damagePhotoUrl: garmentPhotos[0]?.url,
          })),
        }),
      });

      const created = res?.order || res;
      setCreatedOrderModal(created);
      setCart([]);
      setCustomerPhone('');
      setCustomerName('');
      setAdvancePaid('');
      setGarmentPhotos([]);
      setExpressDelivery(false);
    } catch (err: any) {
      alert(err?.message || 'Could not create order. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-white tracking-tight">
          Counter Billing
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Select garment category, type, and service, capture garment photos if needed, and send a WhatsApp receipt.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: 4-Level Selector & Garment Catalog */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Garment Selection &amp; Catalog
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Garment Category → Garment Type → Garment Service → Shop Rate
              </p>
            </div>
            <div className="relative w-full sm:w-60">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search garment or service..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
              />
            </div>
          </div>

          {/* 4-Level Flow: Category -> Garment Type -> Garment Service -> Shop Pricing */}
          <div className="rounded-2xl border border-indigo-100 dark:border-indigo-900/50 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
                <span className="px-2 py-0.5 rounded-full bg-indigo-100/90 dark:bg-indigo-900/60">
                  1. Garment Category
                </span>
                <span className="text-slate-300 dark:text-slate-600">→</span>
                <span className="px-2 py-0.5 rounded-full bg-indigo-100/90 dark:bg-indigo-900/60">
                  2. Garment Type
                </span>
                <span className="text-slate-300 dark:text-slate-600">→</span>
                <span className="px-2 py-0.5 rounded-full bg-indigo-100/90 dark:bg-indigo-900/60">
                  3. Garment Service
                </span>
                <span className="text-slate-300 dark:text-slate-600">→</span>
                <span className="px-2 py-0.5 rounded-full bg-indigo-100/90 dark:bg-indigo-900/60">
                  4. Shop Rate
                </span>
              </div>

              {hasFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('');
                    setSelectedGarmentType('');
                    setSelectedServiceName('');
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-300 transition"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  1. Garment Category
                </label>
                <select
                  value={selectedCategory}
                  onChange={(e) => {
                    setSelectedCategory(e.target.value);
                    setSelectedGarmentType('');
                    setSelectedServiceName('');
                  }}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-100"
                >
                  <option value="">All Garment Categories</option>
                  {categoryOptions.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  2. Garment Type
                </label>
                <select
                  value={selectedGarmentType}
                  onChange={(e) => {
                    setSelectedGarmentType(e.target.value);
                    setSelectedServiceName('');
                  }}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-100"
                >
                  <option value="">All Garment Types</option>
                  {garmentTypeOptions.map((gType) => (
                    <option key={gType} value={gType}>
                      {gType}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  3. Garment Service
                </label>
                <select
                  value={selectedServiceName}
                  onChange={(e) => setSelectedServiceName(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-100"
                >
                  <option value="">All Garment Services</option>
                  {garmentServiceOptions.map((svcName) => (
                    <option key={svcName} value={svcName}>
                      {svcName}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {selectedGarmentType && (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-slate-200/70 dark:border-slate-700/70">
                <div className="flex items-center gap-2.5">
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    4. Shop Rate (₹):
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={customRateInput}
                    onChange={(e) => setCustomRateInput(e.target.value)}
                    className="w-24 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold tabular-nums text-slate-900 dark:text-white"
                  />
                  <span className="text-[11px] text-slate-500">
                    {selectedServiceName || 'Dry Clean'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleAddFromFourLevel}
                  className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add to Bill
                </button>
              </div>
            )}
          </div>

          {loadingServices ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div
                  key={n}
                  className="h-24 rounded-2xl bg-slate-100 dark:bg-slate-800 animate-pulse"
                />
              ))}
            </div>
          ) : filteredServices.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              No saved catalog cards match this filter—use the <strong>4. Shop Rate</strong> add button above or manage rates in <strong>Services &amp; Pricing</strong>.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {filteredServices.map((svc) => {
                const displayName = svc.itemName || svc.name;
                const svcType = svc.serviceType || svc.category || 'Dry Clean';
                const price = Number(svc.basePrice ?? 0);
                const matchingCartQty = cart
                  .filter((c) => c.serviceId === svc.id)
                  .reduce((sum, c) => sum + c.quantity, 0);

                return (
                  <button
                    key={svc.id}
                    type="button"
                    onClick={() =>
                      addItemToCart({
                        serviceId: svc.id,
                        name: displayName,
                        category: svc.category || "Men's Wear",
                        serviceType: svcType,
                        unitPrice: price,
                      })
                    }
                    className={`text-left p-3.5 rounded-2xl border transition relative ${
                      matchingCartQty > 0
                        ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/40'
                        : 'border-slate-200/80 dark:border-slate-800 hover:border-indigo-300 bg-white dark:bg-slate-900'
                    }`}
                  >
                    {matchingCartQty > 0 && (
                      <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[11px] font-semibold tabular-nums">
                        {matchingCartQty}×
                      </span>
                    )}
                    <p className="text-[11px] font-medium text-slate-400 truncate pr-6">
                      {svcType}
                    </p>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5 line-clamp-1">
                      {displayName}
                    </p>
                    <p className="text-sm font-semibold text-indigo-600 dark:text-indigo-400 mt-1.5 tabular-nums">
                      ₹{price}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Customer & Bill Summary */}
        <form
          onSubmit={handleCreateOrder}
          className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-sm space-y-4"
        >
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Customer &amp; Bill Summary
              </h2>
              <button
                type="button"
                onClick={() => setExpressDelivery((v) => !v)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium inline-flex items-center gap-1 border transition tabular-nums ${
                  expressDelivery
                    ? 'bg-amber-500 text-white border-amber-500'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                <Zap className="w-3 h-3" />
                Express (+₹{flatExpressCharge})
              </button>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Express Service adds a flat <strong className="tabular-nums">₹{flatExpressCharge}</strong> priority charge per order for faster turnaround.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Customer Mobile (WhatsApp)
              </label>
              <div className="relative">
                <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  required
                  maxLength={10}
                  placeholder="10-digit number"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800 text-sm tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Customer Name
              </label>
              <div className="relative">
                <User className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  placeholder="Full name"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800 text-sm"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Expected Delivery Date
            </label>
            <div className="relative">
              <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="date"
                required
                value={expectedDate}
                onChange={(e) => setExpectedDate(e.target.value)}
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800 text-sm tabular-nums"
              />
            </div>
          </div>

          {/* Garment Photo Upload during Billing */}
          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5">
                <Camera className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                Garment Photos (Stain / Condition Proof)
              </span>
              <span className="text-[11px] text-slate-400 tabular-nums">
                {garmentPhotos.length}/6
              </span>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                placeholder="Optional note (e.g. Collar stain, loose button)"
                value={photoNote}
                onChange={(e) => setPhotoNote(e.target.value)}
                className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
              <label className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-indigo-400 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer inline-flex items-center gap-1 shrink-0">
                {uploadingPhoto ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Camera className="w-3.5 h-3.5 text-indigo-600" />
                )}
                <span>Upload</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  multiple
                  disabled={uploadingPhoto || garmentPhotos.length >= 6}
                  onChange={handlePhotoSelect}
                  className="hidden"
                />
              </label>
            </div>

            {garmentPhotos.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {garmentPhotos.map((photo, idx) => (
                  <div
                    key={`${idx}-${photo.url.slice(0, 24)}`}
                    className="relative w-16 h-16 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-white"
                  >
                    <img
                      src={photo.url}
                      alt={photo.note || `Garment photo ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => removePhoto(idx)}
                      aria-label="Remove photo"
                      className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-slate-900/75 text-white flex items-center justify-center"
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Itemized Cart with Per-Item Pricing Breakdown */}
          <div className="border-t border-b border-slate-100 dark:border-slate-800 py-3 space-y-2.5 max-h-56 overflow-y-auto">
            {cart.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-5">
                No garments added yet. Select items or use the 4-level selector to build the bill.
              </p>
            ) : (
              cart.map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-2 bg-slate-50/80 dark:bg-slate-800/60 px-3 py-2 rounded-xl"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {item.name} · <span className="font-normal text-slate-500">{item.serviceType}</span>
                    </p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      {item.quantity} × ₹{item.unitPrice} ={' '}
                      <strong className="font-semibold text-slate-800 dark:text-slate-200">
                        ₹{item.quantity * item.unitPrice}
                      </strong>
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                    <button
                      type="button"
                      onClick={() => updateQty(item.key, -1)}
                      className="w-6 h-6 rounded-lg bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 flex items-center justify-center"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="text-xs font-semibold w-5 text-center">{item.quantity}</span>
                    <button
                      type="button"
                      onClick={() => updateQty(item.key, 1)}
                      className="w-6 h-6 rounded-lg bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 flex items-center justify-center"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => updateQty(item.key, -item.quantity)}
                      className="p-1 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Payment & Totals */}
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Advance Paid (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  max={grandTotal}
                  placeholder="0"
                  value={advancePaid}
                  onChange={(e) => setAdvancePaid(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800 text-sm font-semibold tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Payment Mode
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['CASH', 'UPI'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setAdvanceMode(m)}
                      className={`py-2 rounded-xl text-xs font-semibold border transition ${
                        advanceMode === m
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 space-y-1.5 text-xs tabular-nums">
              <div className="flex justify-between text-slate-500">
                <span>Total Garments</span>
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  {totalPieces} pcs
                </span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Garments Subtotal</span>
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  ₹{itemsSubtotal}
                </span>
              </div>
              {expressAmount > 0 && (
                <div className="flex justify-between text-amber-700 dark:text-amber-400">
                  <span>Express Service Fee</span>
                  <span className="font-semibold">+₹{expressAmount}</span>
                </div>
              )}
              {gstEnabled && (
                <div className="flex justify-between text-slate-500">
                  <span>
                    GST ({gstRate}% {gstInclusive ? 'incl.' : 'excl.'})
                  </span>
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    ₹{gstAmount}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-sm font-semibold pt-1 border-t border-slate-200/80 dark:border-slate-700">
                <span className="text-slate-800 dark:text-slate-100">Total Bill</span>
                <span className="text-slate-900 dark:text-white">₹{grandTotal}</span>
              </div>
              <div className="flex justify-between text-sm font-semibold">
                <span className="text-slate-800 dark:text-slate-100">Balance Due</span>
                <span className="text-amber-600 dark:text-amber-400">₹{balanceDue}</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || cart.length === 0}
              className="w-full py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Creating Order &amp; Sending WhatsApp...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Create Order &amp; Send WhatsApp Receipt
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* Instant Post-Order Counter Confirmation & UPI QR Modal */}
      {createdOrderModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-5">
            <div className="text-center">
              <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto mb-3">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                Order {createdOrderModal.orderNumber} Confirmed
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                WhatsApp receipt queued for {createdOrderModal.customer?.name} (
                {createdOrderModal.customer?.phone})
              </p>
            </div>

            {/* Itemized Summary */}
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 space-y-1.5 text-xs tabular-nums">
              {(createdOrderModal.items || []).map((item: any) => {
                const label = item.service?.itemName || item.service?.name || 'Garment';
                return (
                  <div key={item.id} className="flex justify-between">
                    <span className="text-slate-700 dark:text-slate-200">
                      {label} ({item.quantity} × ₹{Number(item.unitPrice)})
                    </span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      ₹{item.quantity * Number(item.unitPrice)}
                    </span>
                  </div>
                );
              })}
              {Number(createdOrderModal.expressFee || 0) > 0 && (
                <div className="flex justify-between text-amber-700 dark:text-amber-400">
                  <span>Express Service Fee</span>
                  <span>+₹{Number(createdOrderModal.expressFee)}</span>
                </div>
              )}
              {Number(createdOrderModal.gstAmount || 0) > 0 && (
                <div className="flex justify-between text-slate-500">
                  <span>GST</span>
                  <span>₹{Number(createdOrderModal.gstAmount)}</span>
                </div>
              )}
              <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex justify-between font-semibold">
                <span>Total: ₹{Number(createdOrderModal.totalAmount)}</span>
                <span className="text-amber-600">
                  Balance: ₹
                  {Math.max(
                    0,
                    Number(createdOrderModal.totalAmount) - Number(createdOrderModal.paidAmount),
                  )}
                </span>
              </div>
            </div>

            {/* Counter UPI QR if customer wants to scan immediately */}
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
                className="py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 hover:bg-slate-50"
              >
                <Printer className="w-3.5 h-3.5" />
                Customer Slip &amp; QR
              </button>

              <button
                type="button"
                onClick={() => {
                  const target = createdOrderModal;
                  setCreatedOrderModal(null);
                  onOrderCreatedRedirect(target);
                }}
                className="py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                Orders &amp; Racks
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};