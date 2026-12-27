import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2, MessageCircle, Store } from 'lucide-react';
import { apiFetch } from '../../lib/apiClient';

interface PublicStore {
  id: string;
  name: string;
  storeCode: string;
  address: string | null;
  phone: string;
  upiVpa: string | null;
  servicePincodes: string[];
}

interface PublicStorePickupPageProps {
  storeCode: string;
  apiBaseUrl?: string;
  onNavigate?: (path: string) => void;
}

type SlotWindowId = 'MORNING' | 'AFTERNOON' | 'EVENING';

const SLOTS: readonly {
  id: SlotWindowId;
  label: string;
  time: string;
  endHourIst: number;
}[] = [
  { id: 'MORNING', label: 'Morning', time: '8 AM – 12 PM', endHourIst: 12 },
  { id: 'AFTERNOON', label: 'Afternoon', time: '12 PM – 4 PM', endHourIst: 16 },
  { id: 'EVENING', label: 'Evening', time: '4 PM – 8 PM', endHourIst: 20 },
];

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function getIstClock(nowMs = Date.now()): { dateStr: string; hour: number } {
  const istDate = new Date(nowMs + IST_OFFSET_MS);
  const year = istDate.getUTCFullYear();
  const month = String(istDate.getUTCMonth() + 1).padStart(2, '0');
  const day = String(istDate.getUTCDate()).padStart(2, '0');
  return {
    dateStr: `${year}-${month}-${day}`,
    hour: istDate.getUTCHours(),
  };
}

function addDaysToIsoDate(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const shifted = new Date(Date.UTC(y, m - 1, d + days));
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const day = String(shifted.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function isSlotPastForDate(
  slotId: SlotWindowId,
  selectedDate: string,
  istClock: { dateStr: string; hour: number },
): boolean {
  if (!selectedDate) return false;
  if (selectedDate < istClock.dateStr) return true;
  if (selectedDate > istClock.dateStr) return false;
  const slot = SLOTS.find((s) => s.id === slotId);
  return slot ? istClock.hour >= slot.endHourIst : false;
}

function getNextAvailableSlot(
  selectedDate: string,
  istClock: { dateStr: string; hour: number },
): SlotWindowId | null {
  const open = SLOTS.find((s) => !isSlotPastForDate(s.id, selectedDate, istClock));
  return open ? open.id : null;
}

export const PublicStorePickupPage: React.FC<PublicStorePickupPageProps> = ({
  storeCode,
  onNavigate,
}) => {
  const [store, setStore] = useState<PublicStore | null>(null);
  const [loadingStore, setLoadingStore] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedMsg, setSubmittedMsg] = useState<string | null>(null);

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const istClock = useMemo(() => getIstClock(nowMs), [nowMs]);
  const todayStr = istClock.dateStr;

  const initialSchedule = useMemo(() => {
    const initialClock = getIstClock();
    const todayNext = getNextAvailableSlot(initialClock.dateStr, initialClock);
    if (todayNext) {
      return { date: initialClock.dateStr, slot: todayNext };
    }
    return {
      date: addDaysToIsoDate(initialClock.dateStr, 1),
      slot: 'MORNING' as SlotWindowId,
    };
  }, []);

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [addressLine, setAddressLine] = useState('');
  const [landmark, setLandmark] = useState('');
  const [pincode, setPincode] = useState('');
  const [preferredDate, setPreferredDate] = useState(initialSchedule.date);
  const [slotWindow, setSlotWindow] = useState<SlotWindowId>(initialSchedule.slot);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const nextAvailableForSelectedDate = useMemo(
    () => getNextAvailableSlot(preferredDate, istClock),
    [preferredDate, istClock],
  );
  const selectedSlotIsPast = useMemo(
    () => isSlotPastForDate(slotWindow, preferredDate, istClock),
    [slotWindow, preferredDate, istClock],
  );
  const allSlotsPastForDate = nextAvailableForSelectedDate === null;

  useEffect(() => {
    if (selectedSlotIsPast && nextAvailableForSelectedDate) {
      setSlotWindow(nextAvailableForSelectedDate);
    }
  }, [selectedSlotIsPast, nextAvailableForSelectedDate]);

  useEffect(() => {
    let active = true;
    setLoadingStore(true);
    setError(null);

    apiFetch(`/api/v1/public/pickup/store/${encodeURIComponent(storeCode)}`, {
      suppress401Log: true,
    })
      .then((data: PublicStore) => {
        if (!active) return;
        setStore(data);
        if (data.servicePincodes?.length === 1) {
          setPincode(data.servicePincodes[0]);
        }
      })
      .catch((err: any) => {
        if (active) {
          setError(
            err?.message || 'Store not found or doorstep pickup is currently disabled.',
          );
        }
      })
      .finally(() => {
        if (active) setLoadingStore(false);
      });

    return () => {
      active = false;
    };
  }, [storeCode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const liveClock = getIstClock();
    if (isSlotPastForDate(slotWindow, preferredDate, liveClock)) {
      const fallback = getNextAvailableSlot(preferredDate, liveClock);
      if (fallback) {
        setSlotWindow(fallback);
        setError('That time slot has passed. Please confirm the next available slot.');
      } else {
        setError('All pickup slots for this date have passed. Please choose tomorrow or a later date.');
      }
      return;
    }
    setError(null);
    setSubmitting(true);

    try {
      const data = await apiFetch(
        `/api/v1/public/pickup/store/${encodeURIComponent(storeCode)}/inquiries`,
        {
          method: 'POST',
          suppress401Log: true,
          body: JSON.stringify({
            customerName,
            customerPhone: customerPhone.replace(/\D/g, '').slice(-10),
            addressLine,
            landmark: landmark || undefined,
            pincode,
            preferredDate,
            slotWindow,
            notes: notes || undefined,
          }),
        },
      );

      setSubmittedMsg(data?.message || 'Pickup request sent!');
    } catch (err: any) {
      const msg = Array.isArray(err?.message)
        ? err.message[0]
        : err?.message || 'Could not submit pickup request.';
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const outOfArea =
    Boolean(store?.servicePincodes?.length) &&
    pincode.length === 6 &&
    !store!.servicePincodes.includes(pincode);

  const whatsappUrl = store
    ? `https://wa.me/91${store.phone.replace(/\D/g, '').slice(-10)}?text=${encodeURIComponent(
        `Hi ${store.name}, I just requested a doorstep pickup on VastraDesk for ${preferredDate} (${slotWindow}). Name: ${customerName}, Pincode: ${pincode}.`,
      )}`
    : '#';

  if (loadingStore) {
    return (
      <div className="min-h-screen bg-[#FAF9F6] px-4 py-10 sm:py-16">
        <div className="max-w-lg mx-auto bg-white rounded-3xl border border-neutral-200 p-6 space-y-4 animate-pulse shadow-sm">
          <div className="h-5 w-44 bg-neutral-200 rounded" />
          <div className="h-3 w-64 bg-neutral-100 rounded" />
          <div className="pt-4 space-y-3">
            <div className="h-10 w-full bg-neutral-100 rounded-xl" />
            <div className="grid grid-cols-2 gap-3">
              <div className="h-10 bg-neutral-100 rounded-xl" />
              <div className="h-10 bg-neutral-100 rounded-xl" />
            </div>
            <div className="h-16 w-full bg-neutral-100 rounded-xl" />
            <div className="h-11 w-full bg-neutral-200 rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  const goBackToDirectory = (e: React.MouseEvent) => {
    if (onNavigate) {
      e.preventDefault();
      onNavigate('/pickup');
    }
  };

  if (!store) {
    return (
      <div className="min-h-screen bg-[#FAF9F6] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl border border-neutral-200 p-6 text-center space-y-3">
          <h1 className="text-lg font-bold text-neutral-950">Store Unavailable</h1>
          <p className="text-sm text-neutral-600">{error}</p>
          <a
            href="/pickup"
            onClick={goBackToDirectory}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--vd-accent,#4f46e5)] hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Find another store by pincode
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF9F6] px-4 py-8 sm:py-14">
      <div className="max-w-lg mx-auto">
        <a
          href="/pickup"
          onClick={goBackToDirectory}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-600 hover:text-neutral-950 mb-4 transition"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          All Pickup Stores
        </a>
        <div className="bg-white rounded-3xl border border-neutral-200 shadow-sm overflow-hidden">
          <div className="px-6 py-5 border-b border-neutral-100 flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2">
                <Store className="w-4 h-4 text-[var(--vd-accent,#4f46e5)]" />
                <h1 className="text-lg font-bold text-neutral-950">{store.name}</h1>
              </div>
              {store.address && (
                <p className="text-xs text-neutral-500 mt-0.5">{store.address}</p>
              )}
            </div>
            <span className="px-2.5 py-1 rounded-full bg-neutral-100 text-[11px] font-semibold text-neutral-700">
              {store.storeCode}
            </span>
          </div>

          {submittedMsg ? (
            <div className="p-8 text-center">
              <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto mb-3" />
              <h2 className="text-xl font-bold text-neutral-950">Pickup Requested!</h2>
              <p className="text-sm text-neutral-600 mt-2">{submittedMsg}</p>

              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-6 w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition"
              >
                <MessageCircle className="w-4 h-4" />
                Message Store on WhatsApp
              </a>

              <a
                href={`/pickup?track=${encodeURIComponent(customerPhone.replace(/\D/g, '').slice(-10))}`}
                onClick={(e) => {
                  if (onNavigate) {
                    e.preventDefault();
                    onNavigate(
                      `/pickup?track=${encodeURIComponent(customerPhone.replace(/\D/g, '').slice(-10))}`,
                    );
                  }
                }}
                className="mt-3 w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-neutral-100 hover:bg-neutral-200/80 text-neutral-900 text-xs font-semibold transition"
              >
                Track Pickup Status Anytime
              </a>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {error && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                  {error}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Your Name *
                </label>
                <input
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g. Srinivas Rao"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 text-sm focus:outline-none focus:border-[var(--vd-accent,#4f46e5)]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Mobile Number *
                  </label>
                  <input
                    required
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={customerPhone}
                    onChange={(e) =>
                      setCustomerPhone(e.target.value.replace(/\D/g, '').slice(0, 10))
                    }
                    placeholder="10-digit number"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 text-sm focus:outline-none focus:border-[var(--vd-accent,#4f46e5)]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Pincode *
                  </label>
                  <input
                    required
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={pincode}
                    onChange={(e) =>
                      setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))
                    }
                    placeholder="e.g. 500090"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 text-sm focus:outline-none focus:border-[var(--vd-accent,#4f46e5)]"
                  />
                  {outOfArea && (
                    <p className="text-[11px] text-amber-700 mt-1">
                      Outside this store’s listed pincodes—they may still confirm on WhatsApp.
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Pickup Address *
                </label>
                <textarea
                  required
                  rows={2}
                  value={addressLine}
                  onChange={(e) => setAddressLine(e.target.value)}
                  placeholder="Flat / House No., Street, Apartment name"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 text-sm focus:outline-none focus:border-[var(--vd-accent,#4f46e5)]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Landmark (Optional)
                </label>
                <input
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  placeholder="Near park, temple, gate no."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 text-sm focus:outline-none focus:border-[var(--vd-accent,#4f46e5)]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Preferred Date *
                </label>
                <input
                  required
                  type="date"
                  min={todayStr}
                  value={preferredDate}
                  onChange={(e) => setPreferredDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 text-sm focus:outline-none focus:border-[var(--vd-accent,#4f46e5)]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-2">
                  Pickup Slot *
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {SLOTS.map((slot) => {
                    const isPast = isSlotPastForDate(slot.id, preferredDate, istClock);
                    const active = !isPast && slotWindow === slot.id;
                    return (
                      <button
                        key={slot.id}
                        type="button"
                        disabled={isPast}
                        onClick={() => {
                          if (!isPast) setSlotWindow(slot.id);
                        }}
                        className={`p-2.5 rounded-xl border text-center transition ${
                          isPast
                            ? 'border-neutral-200 bg-neutral-100 text-neutral-400 cursor-not-allowed opacity-60'
                            : active
                              ? 'border-[var(--vd-accent,#4f46e5)] bg-neutral-950 text-white'
                              : 'border-neutral-200 bg-neutral-50 text-neutral-800 hover:border-neutral-300'
                        }`}
                      >
                        <div className="text-xs font-semibold">{slot.label}</div>
                        <div
                          className={`text-[10px] mt-0.5 ${
                            isPast
                              ? 'text-neutral-400'
                              : active
                                ? 'text-neutral-300'
                                : 'text-neutral-500'
                          }`}
                        >
                          {isPast ? 'Passed' : slot.time}
                        </div>
                      </button>
                    );
                  })}
                </div>
                {allSlotsPastForDate && (
                  <p className="text-[11px] text-amber-700 mt-1.5">
                    All pickup slots for today have passed (IST). Please select tomorrow or a later date.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Notes (Optional)
                </label>
                <input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. 2 blankets, ~5kg daily wear"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 text-sm focus:outline-none focus:border-[var(--vd-accent,#4f46e5)]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || selectedSlotIsPast || allSlotsPastForDate}
                className="w-full py-3 rounded-xl bg-neutral-950 hover:bg-neutral-800 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold transition"
              >
                {submitting ? 'Sending Request...' : 'Request Doorstep Pickup'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};