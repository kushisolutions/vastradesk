import React, { useEffect, useState } from 'react';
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
} from 'lucide-react';
import { apiFetch } from '../lib/apiClient';
import { UpiQrCode } from '../components/UpiQrCode';

interface PosPageProps {
  tenant: any;
  onOrderCreatedRedirect: (createdOrder: any) => void;
}

export const PosPage: React.FC<PosPageProps> = ({ tenant, onOrderCreatedRedirect }) => {
  const [services, setServices] = useState<any[]>([]);
  const [loadingServices, setLoadingServices] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  // Cart & Order state
  const [cart, setCart] = useState<
    Array<{
      serviceId: string;
      name: string;
      category: string;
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
  const [submitting, setSubmitting] = useState(false);

  // Instant Counter Receipt & UPI QR Modal after creating order
  const [createdOrderModal, setCreatedOrderModal] = useState<any | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingServices(true);
    apiFetch('/api/v1/store/services?activeOnly=true')
      .then((data) => {
        if (active) setServices(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        if (active) setServices([]);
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

  const multiplier = expressDelivery ? 1.5 : 1;

  const addToCart = (svc: any) => {
    const label = svc.itemName || svc.name || 'Garment';
    const effectivePrice = Math.round(Number(svc.basePrice) * multiplier);
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.serviceId === svc.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantity: copy[idx].quantity + 1, unitPrice: effectivePrice };
        return copy;
      }
      return [
        ...prev,
        {
          serviceId: svc.id,
          name: label,
          category: svc.serviceType || svc.category || 'Dry Clean',
          unitPrice: effectivePrice,
          quantity: 1,
        },
      ];
    });
  };

  const updateQty = (serviceId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.serviceId === serviceId
            ? { ...item, quantity: Math.max(0, item.quantity + delta) }
            : item,
        )
        .filter((item) => item.quantity > 0),
    );
  };

  const totalPieces = cart.reduce((s, i) => s + i.quantity, 0);
  const totalAmount = cart.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
  const advanceNum = Math.min(totalAmount, Math.max(0, Number(advancePaid || 0)));
  const balanceDue = Math.max(0, totalAmount - advanceNum);

  const filteredServices = services.filter((s) =>
    `${s.itemName || s.name || ''} ${s.serviceType || s.category || ''}`
      .toLowerCase()
      .includes(searchTerm.toLowerCase()),
  );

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
          items: cart.map((c) => ({
            serviceId: c.serviceId,
            quantity: c.quantity,
            itemNotes: expressDelivery ? 'Express 1.5x' : c.itemNotes,
          })),
        }),
      });

      const created = res?.order || res;
      setCreatedOrderModal(created);
      setCart([]);
      setCustomerPhone('');
      setCustomerName('');
      setAdvancePaid('');
    } catch (err: any) {
      alert(err?.message || 'Could not create order. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
          Counter Billing
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Select garments, record customer details, and send an instant WhatsApp receipt.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Garment Catalog */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Garment Catalog
            </h2>
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search garment or service..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>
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
            <div className="py-12 text-center text-sm text-slate-500">
              No active services found. Add or enable items in{' '}
              <strong>Services &amp; Pricing</strong>.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {filteredServices.map((svc) => {
                const inCart = cart.find((c) => c.serviceId === svc.id);
                const price = Math.round(Number(svc.basePrice) * multiplier);
                const displayName = svc.itemName || svc.name;
                return (
                  <button
                    key={svc.id}
                    type="button"
                    onClick={() => addToCart(svc)}
                    className={`text-left p-3.5 rounded-2xl border transition relative ${
                      inCart
                        ? 'border-indigo-600 bg-indigo-50/60 dark:bg-indigo-950/40 shadow-sm'
                        : 'border-slate-200/80 dark:border-slate-800 hover:border-indigo-300 bg-white dark:bg-slate-900'
                    }`}
                  >
                    {inCart && (
                      <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[11px] font-bold">
                        {inCart.quantity}×
                      </span>
                    )}
                    <p className="text-[11px] font-medium text-slate-400">
                      {svc.serviceType || svc.category || 'Dry Clean'}
                    </p>
                    <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5 line-clamp-1">
                      {displayName}
                    </p>
                    <p className="text-sm font-extrabold text-indigo-600 dark:text-indigo-400 mt-1.5">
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
          className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Customer &amp; Bill Summary
            </h2>
            <button
              type="button"
              onClick={() => setExpressDelivery((v) => !v)}
              className={`px-3 py-1 rounded-full text-xs font-semibold inline-flex items-center gap-1 border transition ${
                expressDelivery
                  ? 'bg-amber-500 text-white border-amber-500'
                  : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              }`}
            >
              <Zap className="w-3 h-3" />
              Express 1.5×
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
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
                  className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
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
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Promised Delivery Date
            </label>
            <div className="relative">
              <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="date"
                required
                value={expectedDate}
                onChange={(e) => setExpectedDate(e.target.value)}
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800 text-sm"
              />
            </div>
          </div>

          {/* Itemized Cart with Per-Item Pricing Breakdown */}
          <div className="border-t border-b border-slate-100 dark:border-slate-800 py-3 space-y-2.5 max-h-60 overflow-y-auto">
            {cart.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-6">
                No garments added yet. Tap items from the catalog to build the bill.
              </p>
            ) : (
              cart.map((item) => (
                <div
                  key={item.serviceId}
                  className="flex items-center justify-between gap-2 bg-slate-50/80 dark:bg-slate-800/60 px-3 py-2 rounded-xl"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {item.name}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {item.quantity} × ₹{item.unitPrice} ={' '}
                      <strong className="text-slate-800 dark:text-slate-200">
                        ₹{item.quantity * item.unitPrice}
                      </strong>
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => updateQty(item.serviceId, -1)}
                      className="w-6 h-6 rounded-lg bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 flex items-center justify-center"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="text-xs font-bold w-5 text-center">{item.quantity}</span>
                    <button
                      type="button"
                      onClick={() => updateQty(item.serviceId, 1)}
                      className="w-6 h-6 rounded-lg bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 flex items-center justify-center"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => updateQty(item.serviceId, -item.quantity)}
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
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Advance Paid (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  max={totalAmount}
                  placeholder="0"
                  value={advancePaid}
                  onChange={(e) => setAdvancePaid(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Payment Mode
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['CASH', 'UPI'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setAdvanceMode(m)}
                      className={`py-2 rounded-xl text-xs font-bold border transition ${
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

            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 space-y-1.5 text-xs">
              <div className="flex justify-between text-slate-500">
                <span>Total Garments</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {totalPieces} pcs
                </span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Total Bill</span>
                <span className="font-bold text-slate-900 dark:text-white">₹{totalAmount}</span>
              </div>
              <div className="flex justify-between text-sm font-extrabold pt-1 border-t border-slate-200/80 dark:border-slate-700">
                <span className="text-slate-800 dark:text-slate-100">Balance Due</span>
                <span className="text-amber-600 dark:text-amber-400">₹{balanceDue}</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || cart.length === 0}
              className="w-full py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold shadow-sm inline-flex items-center justify-center gap-2 transition disabled:opacity-50"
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

      {/* Smooth Post-Order Counter Confirmation & UPI QR Modal */}
      {createdOrderModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-5">
            <div className="text-center">
              <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto mb-3">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                Order {createdOrderModal.orderNumber} Confirmed
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                WhatsApp receipt queued for {createdOrderModal.customer?.name} (
                {createdOrderModal.customer?.phone})
              </p>
            </div>

            {/* Itemized Summary */}
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 space-y-1.5 text-xs">
              {(createdOrderModal.items || []).map((item: any) => {
                const label =
                  item.service?.itemName || item.service?.name || 'Garment';
                return (
                  <div key={item.id} className="flex justify-between">
                    <span className="text-slate-700 dark:text-slate-200">
                      {label} ({item.quantity} × ₹{Number(item.unitPrice)})
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      ₹{item.quantity * Number(item.unitPrice)}
                    </span>
                  </div>
                );
              })}
              <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex justify-between font-bold">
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