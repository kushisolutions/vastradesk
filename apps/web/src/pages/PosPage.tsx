import React, { useState, useRef, useMemo } from 'react';
import {
  Search,
  Plus,
  Minus,
  Trash2,
  Phone,
  User,
  Calendar,
  Camera,
  CheckCircle2,
  ArrowDown,
  Sparkles,
} from 'lucide-react';
import { ServiceItem, Order } from '../types';
import { GarmentIcon, ServiceBadge } from '../components/VisualIcons';

interface CartEntry {
  service: ServiceItem;
  quantity: number;
  itemNotes: string;
  damagePhotoUrl?: string;
}

interface PosPageProps {
  services: ServiceItem[];
  existingOrders?: Order[];
  storeCode: string;
  isOnline: boolean;
  nextSeq: number;
  onCreateOrder: (apiPayload: any, optimisticOrder: Order) => Promise<void>;
}

function getDateOffset(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
}

export const PosPage: React.FC<PosPageProps> = ({
  services,
  existingOrders = [],
  storeCode,
  nextSeq,
  onCreateOrder,
}) => {
  const activeServices = services.filter((s) => s.isActive);
  const categories = ['All', ...Array.from(new Set(activeServices.map((s) => s.category)))];

  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [deliveryDate, setDeliveryDate] = useState(() => getDateOffset(2));
  const [advancePaid, setAdvancePaid] = useState('');
  const [advanceMode, setAdvanceMode] = useState<'CASH' | 'UPI'>('CASH');
  const [submitting, setSubmitting] = useState(false);
  const [lastCreatedNumber, setLastCreatedNumber] = useState<string | null>(null);

  const checkoutRef = useRef<HTMLDivElement>(null);
  const phoneInputRef = useRef<HTMLInputElement>(null);

  const knownCustomers = useMemo(() => {
    const map = new Map<string, string>();
    for (const o of existingOrders) {
      if (o.customerPhone && o.customerName && !map.has(o.customerPhone)) {
        map.set(o.customerPhone, o.customerName);
      }
    }
    return map;
  }, [existingOrders]);

  const handlePhoneChange = (val: string) => {
    setCustomerPhone(val);
    const clean = val.trim();
    if (clean.length >= 10 && knownCustomers.has(clean)) {
      setCustomerName(knownCustomers.get(clean)!);
    }
  };

  const filteredServices = activeServices.filter((s) => {
    const matchesCat = selectedCategory === 'All' || s.category === selectedCategory;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      s.itemName.toLowerCase().includes(q) ||
      s.serviceType.toLowerCase().includes(q) ||
      s.category.toLowerCase().includes(q);
    return matchesCat && matchesSearch;
  });

  const addToCart = (service: ServiceItem) => {
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.service.id === service.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantity: copy[idx].quantity + 1 };
        return copy;
      }
      return [...prev, { service, quantity: 1, itemNotes: '' }];
    });
  };

  const updateQty = (serviceId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.service.id === serviceId ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0),
    );
  };

  const updateNote = (serviceId: string, itemNotes: string) => {
    setCart((prev) =>
      prev.map((c) => (c.service.id === serviceId ? { ...c, itemNotes } : c)),
    );
  };

  const handlePhotoAttach = (serviceId: string, file?: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const url = typeof reader.result === 'string' ? reader.result : undefined;
      setCart((prev) =>
        prev.map((c) => (c.service.id === serviceId ? { ...c, damagePhotoUrl: url } : c)),
      );
    };
    reader.readAsDataURL(file);
  };

  const totalPieces = cart.reduce((s, c) => s + c.quantity, 0);
  const totalAmount = cart.reduce((s, c) => s + c.service.basePrice * c.quantity, 0);

  const scrollToCheckout = () => {
    checkoutRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(() => phoneInputRef.current?.focus(), 350);
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0 || !customerPhone.trim() || !customerName.trim()) return;
    setSubmitting(true);

    const advanceNum = Math.min(totalAmount, Math.max(0, Number(advancePaid || 0)));
    const orderNum = `${storeCode}-${String(nextSeq).padStart(4, '0')}`;

    const apiPayload = {
      customerPhone: customerPhone.trim(),
      customerName: customerName.trim(),
      expectedDeliveryAt: new Date(deliveryDate).toISOString(),
      advancePaid: advanceNum,
      advanceMode: advanceNum > 0 ? advanceMode : undefined,
      items: cart.map((c) => ({
        serviceId: c.service.id,
        quantity: c.quantity,
        itemNotes: c.itemNotes.trim() || undefined,
        damagePhotoUrl: c.damagePhotoUrl,
      })),
    };

    const optimisticOrder: Order = {
      id: crypto.randomUUID(),
      orderNumber: orderNum,
      publicToken: crypto.randomUUID(),
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      status: 'RECEIVED',
      totalAmount,
      paidAmount: advanceNum,
      paymentStatus: advanceNum >= totalAmount ? 'PAID' : advanceNum > 0 ? 'PARTIAL' : 'UNPAID',
      paymentMode: advanceNum > 0 ? advanceMode : undefined,
      expectedDeliveryAt: deliveryDate,
      createdAt: new Date().toISOString(),
      items: cart.map((c, idx) => ({
        id: String(idx),
        serviceId: c.service.id,
        itemName: c.service.itemName,
        serviceType: c.service.serviceType,
        quantity: c.quantity,
        unitPrice: c.service.basePrice,
        tagCode: `${idx + 1}/${totalPieces}`,
        itemNotes: c.itemNotes,
        damagePhotoUrl: c.damagePhotoUrl,
      })),
    };

    try {
      await onCreateOrder(apiPayload, optimisticOrder);
      setCart([]);
      setCustomerPhone('');
      setCustomerName('');
      setAdvancePaid('');
      setLastCreatedNumber(orderNum);
      setTimeout(() => setLastCreatedNumber(null), 5000);
    } finally {
      setSubmitting(false);
    }
  };

  const quickDeliveryOptions = [
    { label: 'Tomorrow', date: getDateOffset(1) },
    { label: 'In 2 Days', date: getDateOffset(2) },
    { label: 'In 3 Days', date: getDateOffset(3) },
  ];

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">
            Create New Order
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Follow 2 simple steps: tap clothes on the left, enter customer details on the right.
          </p>
        </div>

        {lastCreatedNumber && (
          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-300 text-xs font-semibold">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            Bill {lastCreatedNumber} saved & WhatsApp receipt sent!
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 space-y-3.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-400">
              <span className="w-5 h-5 rounded-full bg-indigo-600 text-white inline-flex items-center justify-center text-[11px]">
                1
              </span>
              Tap Garments to Add
            </span>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
            <input
              type="text"
              placeholder="Search cloth or service (e.g. Shirt, Saree, Steam)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 text-base sm:text-sm bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 text-slate-900 dark:text-slate-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all shrink-0 ${
                  selectedCategory === cat
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200/90 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {filteredServices.length === 0 ? (
            <div className="smooth-card p-8 text-center text-sm text-slate-400">
              No items found. Check your search or add items in Rate Card.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
              {filteredServices.map((s) => {
                const inCart = cart.find((c) => c.service.id === s.id);
                return (
                  <div
                    key={s.id}
                    onClick={() => addToCart(s)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => e.key === 'Enter' && addToCart(s)}
                    className={`relative p-3.5 rounded-2xl border text-left cursor-pointer select-none transition-all active:scale-[0.98] ${
                      inCart
                        ? 'bg-indigo-50/50 dark:bg-indigo-950/50 border-indigo-500 ring-2 ring-indigo-500/20 shadow-sm'
                        : 'bg-white dark:bg-slate-900 border-slate-200/85 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700 shadow-[0_1px_2px_rgba(15,23,42,0.03)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 mb-2.5">
                      <GarmentIcon itemName={s.itemName} category={s.category} />
                      {inCart ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-indigo-600 text-white text-xs font-bold shadow-sm">
                          {inCart.quantity}×
                        </span>
                      ) : (
                        <span className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300 flex items-center justify-center text-sm font-bold">
                          +
                        </span>
                      )}
                    </div>

                    <div className="mb-1.5">
                      <ServiceBadge serviceType={s.serviceType} />
                    </div>

                    <p className="font-bold text-slate-900 dark:text-slate-100 text-sm leading-snug line-clamp-1">
                      {s.itemName}
                    </p>

                    <div className="mt-2 flex items-center justify-between">
                      <p className="text-base font-bold text-slate-900 dark:text-slate-100">
                        ₹{s.basePrice}
                      </p>
                      {inCart && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateQty(s.id, -1);
                          }}
                          className="w-7 h-7 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center hover:bg-rose-50 dark:hover:bg-rose-950 hover:text-rose-600"
                          title="Remove 1"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div ref={checkoutRef} className="lg:col-span-5 lg:sticky lg:top-20 scroll-mt-16 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-400">
              <span className="w-5 h-5 rounded-full bg-indigo-600 text-white inline-flex items-center justify-center text-[11px]">
                2
              </span>
              Customer Details & Bill
            </span>
          </div>

          <form onSubmit={handleSubmitOrder} className="smooth-card p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <p className="font-bold text-slate-900 dark:text-slate-100 text-sm sm:text-base">
                Selected Clothes
              </p>
              <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 text-xs font-bold">
                {totalPieces} {totalPieces === 1 ? 'Piece' : 'Pieces'}
              </span>
            </div>

            <div className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    Customer Mobile (for WhatsApp) *
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                    <input
                      ref={phoneInputRef}
                      type="tel"
                      inputMode="numeric"
                      placeholder="10-digit number"
                      value={customerPhone}
                      onChange={(e) => handlePhoneChange(e.target.value)}
                      className="w-full pl-9 pr-3 py-2.5 text-base sm:text-sm bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl focus:outline-none focus:border-indigo-500"
                      required
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    Customer Name *
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                    <input
                      type="text"
                      placeholder="e.g. Ramesh"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="w-full pl-9 pr-3 py-2.5 text-base sm:text-sm bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl focus:outline-none focus:border-indigo-500"
                      required
                    />
                  </div>
                </div>
              </div>
              {customerPhone.trim().length >= 10 && knownCustomers.has(customerPhone.trim()) && (
                <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                  <Sparkles className="w-3 h-3" /> Repeat customer found — name filled automatically!
                </p>
              )}
            </div>

            {cart.length === 0 ? (
              <div className="py-7 px-4 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-500 dark:text-slate-400">
                No clothes added yet. Tap any garment box on the left to add it here.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-0.5">
                {cart.map((entry) => (
                  <div
                    key={entry.service.id}
                    className="p-3 rounded-xl bg-slate-50/90 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <GarmentIcon
                          itemName={entry.service.itemName}
                          category={entry.service.category}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                            {entry.service.itemName}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {entry.service.serviceType} · ₹{entry.service.basePrice} × {entry.quantity} ={' '}
                            <strong className="text-slate-800 dark:text-slate-200">
                              ₹{entry.service.basePrice * entry.quantity}
                            </strong>
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => updateQty(entry.service.id, -1)}
                          className="w-8 h-8 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 active:scale-95"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-6 text-center text-sm font-bold text-slate-900 dark:text-slate-100">
                          {entry.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQty(entry.service.id, 1)}
                          className="w-8 h-8 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 active:scale-95"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => updateQty(entry.service.id, -entry.quantity)}
                          className="w-8 h-8 rounded-lg text-slate-400 hover:text-rose-600 flex items-center justify-center"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        placeholder="Stain or damage note (optional)..."
                        value={entry.itemNotes}
                        onChange={(e) => updateNote(entry.service.id, e.target.value)}
                        className="flex-1 px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:border-indigo-400"
                      />
                      <label className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer flex items-center gap-1 shrink-0">
                        <Camera className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                        <span>{entry.damagePhotoUrl ? 'Photo Added' : 'Photo'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          className="hidden"
                          onChange={(e) => handlePhotoAttach(entry.service.id, e.target.files?.[0])}
                        />
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-1.5 pt-1">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" /> When will clothes be ready?
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {quickDeliveryOptions.map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setDeliveryDate(opt.date)}
                    className={`py-2 px-2 rounded-xl text-xs font-semibold border transition-all ${
                      deliveryDate === opt.date
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
                <input
                  type="date"
                  value={deliveryDate}
                  onChange={(e) => setDeliveryDate(e.target.value)}
                  className="px-2 py-1.5 text-xs font-medium bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  Advance Paid Now (₹)
                </label>
                {totalAmount > 0 && (
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setAdvancePaid('0')}
                      className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[10px] font-semibold text-slate-700 dark:text-slate-300"
                    >
                      ₹0 (Pay Later)
                    </button>
                    <button
                      type="button"
                      onClick={() => setAdvancePaid(String(totalAmount))}
                      className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/70 hover:bg-emerald-100 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300"
                    >
                      Full Paid (₹{totalAmount})
                    </button>
                  </div>
                )}
              </div>
              <div className="flex gap-2">
                <input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  max={totalAmount || undefined}
                  placeholder="0"
                  value={advancePaid}
                  onChange={(e) => setAdvancePaid(e.target.value)}
                  className="flex-1 px-3 py-2 text-base sm:text-sm font-bold bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
                />
                <div className="flex rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-slate-50 dark:bg-slate-800/80">
                  {(['CASH', 'UPI'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setAdvanceMode(m)}
                      className={`px-3.5 py-2 text-xs font-bold transition-colors ${
                        advanceMode === m
                          ? 'bg-slate-900 dark:bg-indigo-600 text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    Total Bill Amount
                  </p>
                  {totalAmount > 0 && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Balance at pickup: ₹
                      {Math.max(0, totalAmount - Math.min(totalAmount, Number(advancePaid || 0)))}
                    </p>
                  )}
                </div>
                <span className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                  ₹{totalAmount}
                </span>
              </div>

              <button
                type="submit"
                disabled={submitting || cart.length === 0}
                className="w-full min-h-[48px] py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-[0.99] disabled:opacity-50 text-white font-bold text-sm shadow-sm transition-all"
              >
                {submitting ? 'Saving Bill...' : 'Save Order & Send WhatsApp Bill'}
              </button>
            </div>
          </form>
        </div>
      </div>

      {cart.length > 0 && (
        <div
          className="lg:hidden fixed inset-x-3 z-20"
          style={{ bottom: 'calc(4.4rem + env(safe-area-inset-bottom))' }}
        >
          <button
            type="button"
            onClick={scrollToCheckout}
            className="w-full px-4 py-3 rounded-2xl bg-slate-900 dark:bg-indigo-600 text-white shadow-lg shadow-slate-900/25 flex items-center justify-between active:scale-[0.99] transition-transform"
          >
            <div className="flex items-center gap-2.5">
              <span className="px-2 py-0.5 rounded-lg bg-indigo-500 dark:bg-indigo-800 text-white text-xs font-bold">
                {totalPieces} {totalPieces === 1 ? 'piece' : 'pieces'}
              </span>
              <span className="font-bold text-base">₹{totalAmount}</span>
            </div>
            <span className="text-xs font-semibold text-indigo-300 dark:text-indigo-100 flex items-center gap-1">
              Next: Customer Details <ArrowDown className="w-3.5 h-3.5" />
            </span>
          </button>
        </div>
      )}
    </div>
  );
};
