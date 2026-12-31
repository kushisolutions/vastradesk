import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Clock,
  Hash,
  MapPin,
  Phone,
  RefreshCw,
  Search,
  Sparkles,
  Store,
  Truck,
} from 'lucide-react';
import { apiFetch } from '../../lib/apiClient';
import { VastraDeskWordmark } from '../../components/VastraDeskWordmark';

interface PublicStore {
  id: string;
  name: string;
  storeCode: string;
  address: string | null;
  phone: string;
  upiVpa: string | null;
  servicePincodes: string[];
}

interface PublicPickupDirectoryPageProps {
  apiBaseUrl?: string;
  onSelectStore?: (storeCode: string) => void;
  onNavigate?: (path: string) => void;
}

const POPULAR_AREAS = [
  { pin: '500090', area: 'Bachupally' },
  { pin: '500072', area: 'KPHB' },
  { pin: '500049', area: 'Miyapur' },
  { pin: '500084', area: 'Gachibowli' },
];

interface TrackedInquiry {
  id: string;
  customerName: string;
  addressLine: string;
  pincode: string;
  preferredDate: string;
  slotWindow: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  rejectionReason: string | null;
  tenant: {
    name: string;
    storeCode: string;
    phone: string;
  };
  order: {
    id: string;
    orderNumber: string;
    publicToken: string;
    status: string;
    totalAmount: number;
    paidAmount: number;
    paymentStatus: string;
    deliveryTasks: Array<{
      id: string;
      type: 'PICKUP' | 'DROP';
      status: string;
      slotWindow: string;
    }>;
  } | null;
}

export const PublicPickupDirectoryPage: React.FC<PublicPickupDirectoryPageProps> = ({
  onSelectStore,
  onNavigate,
}) => {
  const codeInputRef = useRef<HTMLInputElement>(null);
  const trackPhoneInputRef = useRef<HTMLInputElement>(null);
  const requestSeqRef = useRef(0);

  const initialParams = (() => {
    try {
      const qs = new URLSearchParams(window.location.search);
      const track = (qs.get('track') || '').replace(/\D/g, '').slice(-10);
      const pin = (qs.get('pincode') || '').replace(/\D/g, '').slice(0, 6);
      const modeParam = (qs.get('mode') || '').trim().toUpperCase();
      return { track, pin, modeParam };
    } catch {
      return { track: '', pin: '', modeParam: '' };
    }
  })();

  const initialTrackPhone = initialParams.track;
  const initialPincode = initialParams.pin.length === 6 ? initialParams.pin : '500090';

  const [mode, setMode] = useState<'PINCODE' | 'CODE' | 'TRACK'>(
    initialTrackPhone.length === 10 || initialParams.modeParam === 'TRACK'
      ? 'TRACK'
      : initialParams.modeParam === 'CODE'
        ? 'CODE'
        : 'PINCODE',
  );
  const [pincode, setPincode] = useState(initialPincode);
  const [directCode, setDirectCode] = useState('');
  const [stores, setStores] = useState<PublicStore[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchedPin, setSearchedPin] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [trackPhone, setTrackPhone] = useState(initialTrackPhone);
  const [trackedInquiries, setTrackedInquiries] = useState<TrackedInquiry[]>([]);
  const [loadingTrack, setLoadingTrack] = useState(false);
  const [trackSearched, setTrackSearched] = useState(false);
  const [trackError, setTrackError] = useState<string | null>(null);

  const navigateTo = useCallback(
    (path: string) => {
      if (onNavigate) {
        onNavigate(path);
        return;
      }
      window.location.href = path;
    },
    [onNavigate],
  );

  const runSearch = useCallback(async (rawPin: string, forceRefresh = false) => {
    const cleanPin = rawPin.replace(/\D/g, '').slice(0, 6);
    setPincode(cleanPin);

    if (cleanPin.length !== 6) {
      setError('Please enter a valid 6-digit pincode.');
      return;
    }

    const seq = ++requestSeqRef.current;
    setError(null);
    setLoading(true);
    setSearchedPin(cleanPin);

    try {
      const data = await apiFetch(
        `/api/v1/public/pickup/stores?pincode=${cleanPin}`,
        { suppress401Log: true, bypassCache: forceRefresh },
      );
      if (seq !== requestSeqRef.current) return;
      setStores(Array.isArray(data) ? data : []);
    } catch (err: any) {
      if (seq !== requestSeqRef.current) return;
      setStores([]);
      setError(err?.message || 'Unable to load stores right now.');
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, []);

  const runTrackLookup = useCallback(async (rawPhone: string) => {
    const cleanPhone = rawPhone.replace(/\D/g, '').slice(-10);
    setTrackPhone(cleanPhone);
    if (cleanPhone.length !== 10) {
      setTrackError('Please enter your 10-digit mobile number.');
      return;
    }
    setTrackError(null);
    setLoadingTrack(true);
    setTrackSearched(true);
    try {
      const data = await apiFetch(
        `/api/v1/public/pickup/status?phone=${encodeURIComponent(cleanPhone)}`,
        { suppress401Log: true, bypassCache: true },
      );
      setTrackedInquiries(Array.isArray(data) ? (data as TrackedInquiry[]) : []);
    } catch (err: any) {
      setTrackedInquiries([]);
      setTrackError(err?.message || 'Unable to check pickup status right now.');
    } finally {
      setLoadingTrack(false);
    }
  }, []);

  useEffect(() => {
    if (initialTrackPhone.length === 10) {
      void runTrackLookup(initialTrackPhone);
    } else if (initialParams.modeParam !== 'TRACK') {
      void runSearch(initialPincode);
    } else {
      setLoading(false);
    }
  }, [runSearch, runTrackLookup, initialTrackPhone, initialPincode, initialParams.modeParam]);

  useEffect(() => {
    let timer: number | null = null;
    if (mode === 'CODE') {
      timer = window.setTimeout(() => codeInputRef.current?.focus(), 60);
    } else if (mode === 'TRACK') {
      timer = window.setTimeout(() => trackPhoneInputRef.current?.focus(), 60);
    }
    return () => {
      if (timer !== null) {
        window.clearTimeout(timer);
      }
    };
  }, [mode]);

  const openStore = (storeCode: string) => {
    const clean = storeCode.trim().toUpperCase();
    if (!clean) return;
    if (onSelectStore) {
      onSelectStore(clean);
      return;
    }
    navigateTo(`/p/${encodeURIComponent(clean)}`);
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-neutral-950 flex flex-col">
      {/* Minimal Customer Header */}
      <header className="sticky top-0 z-20 bg-white/85 backdrop-blur-md border-b border-neutral-200/70">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigateTo('/')}
            className="inline-flex items-center gap-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vd-accent,#4f46e5)] rounded-lg"
          >
            <img
              src="/favicon.svg"
              alt="VastraDesk"
              className="w-8 h-8 object-contain shrink-0 select-none"
            />
            <span className="inline-flex items-center gap-1.5 text-base font-extrabold tracking-tight text-neutral-950">
              <VastraDeskWordmark />
              <span className="text-xs font-bold text-neutral-500">Pickup</span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMode(mode === 'TRACK' ? 'PINCODE' : 'TRACK')}
            className="text-xs font-semibold text-neutral-600 hover:text-neutral-950 px-3 py-1.5 rounded-lg hover:bg-neutral-100 transition"
          >
            {mode === 'TRACK' ? 'Book new pickup' : 'Track my pickup'}
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-14">
        {/* Hero */}
        <div className="text-center max-w-lg mx-auto mb-7">
          <h1 className="text-3xl sm:text-[2.5rem] font-extrabold tracking-tight text-neutral-950 leading-[1.12]">
            Laundry &amp; Dry Cleaning at Your Doorstep
          </h1>
          <p className="mt-3 text-sm sm:text-base text-neutral-600 leading-relaxed">
            Find a trusted cleaner in your neighborhood and pick a convenient pickup slot.
          </p>
        </div>

        {/* Focused Search Card with Mode Switcher */}
        <div className="max-w-xl mx-auto bg-white rounded-3xl border border-neutral-200/90 shadow-sm p-3 sm:p-4 space-y-3">
          {/* Segmented Control */}
          <div
            role="tablist"
            aria-label="Find a laundry store or track pickup"
            className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-neutral-100/90"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'PINCODE'}
              onClick={() => {
                setMode('PINCODE');
                if (!searchedPin) void runSearch(pincode || '500090');
              }}
              className={`py-2 px-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition ${
                mode === 'PINCODE'
                  ? 'bg-white text-neutral-950 shadow-sm'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>By Pincode</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'CODE'}
              onClick={() => setMode('CODE')}
              className={`py-2 px-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition ${
                mode === 'CODE'
                  ? 'bg-white text-neutral-950 shadow-sm'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              <Hash className="w-3.5 h-3.5" />
              <span>Store Code</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'TRACK'}
              onClick={() => setMode('TRACK')}
              className={`py-2 px-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition ${
                mode === 'TRACK'
                  ? 'bg-white text-neutral-950 shadow-sm'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              <Truck className="w-3.5 h-3.5" />
              <span>Track Pickup</span>
            </button>
          </div>

          {mode === 'PINCODE' ? (
            <>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runSearch(pincode, true);
                }}
                className="flex flex-col sm:flex-row gap-2"
              >
                <div className="relative flex-1">
                  <MapPin className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={pincode}
                    onChange={(e) => {
                      const clean = e.target.value.replace(/\D/g, '').slice(0, 6);
                      setPincode(clean);
                      if (error) setError(null);
                      if (clean.length === 6) {
                        void runSearch(clean);
                      }
                    }}
                    placeholder="Enter 6-digit pincode"
                    aria-label="Enter 6-digit pincode"
                    className="w-full pl-10 pr-4 py-3 rounded-xl bg-neutral-50 border border-neutral-200 text-neutral-950 placeholder:text-neutral-400 focus:outline-none focus:bg-white focus:border-[var(--vd-accent,#4f46e5)] focus:ring-2 focus:ring-[var(--vd-accent,#4f46e5)]/15 text-sm font-bold tracking-[0.14em] transition"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-neutral-950 hover:bg-neutral-800 disabled:opacity-60 text-white text-sm font-semibold transition shrink-0"
                >
                  <Search className="w-4 h-4" />
                  {loading ? 'Searching...' : 'Find Stores'}
                </button>
              </form>

              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className="text-[11px] font-medium text-neutral-400 mr-1">
                  Popular:
                </span>
                {POPULAR_AREAS.map((item) => {
                  const active = searchedPin === item.pin && !error;
                  return (
                    <button
                      key={item.pin}
                      type="button"
                      onClick={() => void runSearch(item.pin)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition ${
                        active
                          ? 'bg-neutral-950 text-white border-neutral-950'
                          : 'bg-neutral-50 text-neutral-600 border-neutral-200 hover:border-neutral-400 hover:text-neutral-900'
                      }`}
                    >
                      {item.area} · {item.pin}
                    </button>
                  );
                })}
              </div>
            </>
          ) : mode === 'CODE' ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                openStore(directCode);
              }}
              className="space-y-2.5"
            >
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Store className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={codeInputRef}
                    type="text"
                    value={directCode}
                    onChange={(e) => setDirectCode(e.target.value.toUpperCase())}
                    placeholder="Store code (e.g. ST01)"
                    aria-label="Store code"
                    className="w-full pl-10 pr-4 py-3 rounded-xl bg-neutral-50 border border-neutral-200 text-neutral-950 placeholder:text-neutral-400 focus:outline-none focus:bg-white focus:border-[var(--vd-accent,#4f46e5)] focus:ring-2 focus:ring-[var(--vd-accent,#4f46e5)]/15 text-sm font-bold uppercase tracking-wider transition"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!directCode.trim()}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-neutral-950 hover:bg-neutral-800 disabled:opacity-50 text-white text-sm font-semibold transition shrink-0"
                >
                  Continue
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-neutral-500 px-1">
                Ask your local cleaner for their short code to go straight to their booking form.
              </p>
            </form>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runTrackLookup(trackPhone);
              }}
              className="space-y-2.5"
            >
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Phone className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={trackPhoneInputRef}
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={trackPhone}
                    onChange={(e) => {
                      const clean = e.target.value.replace(/\D/g, '').slice(0, 10);
                      setTrackPhone(clean);
                      if (trackError) setTrackError(null);
                    }}
                    placeholder="Enter 10-digit mobile number"
                    aria-label="10-digit mobile number"
                    className="w-full pl-10 pr-4 py-3 rounded-xl bg-neutral-50 border border-neutral-200 text-neutral-950 placeholder:text-neutral-400 focus:outline-none focus:bg-white focus:border-[var(--vd-accent,#4f46e5)] focus:ring-2 focus:ring-[var(--vd-accent,#4f46e5)]/15 text-sm font-bold tracking-wider transition"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loadingTrack}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-neutral-950 hover:bg-neutral-800 disabled:opacity-60 text-white text-sm font-semibold transition shrink-0"
                >
                  <Search className="w-4 h-4" />
                  {loadingTrack ? 'Checking...' : 'Check Status'}
                </button>
              </div>
              <p className="text-xs text-neutral-500 px-1">
                Check whether your pickup is approved, collected, ready, or out for delivery.
              </p>
            </form>
          )}
        </div>

        {/* Track Status Results */}
        {mode === 'TRACK' && (
          <section aria-live="polite" className="mt-7 max-w-xl mx-auto space-y-3 min-h-[120px]">
            {loadingTrack && (
              <div className="rounded-2xl bg-white border border-neutral-200 p-5 animate-pulse space-y-2">
                <div className="h-4 w-44 bg-neutral-200 rounded" />
                <div className="h-3 w-64 bg-neutral-100 rounded" />
              </div>
            )}

            {!loadingTrack && trackError && (
              <div className="rounded-2xl bg-white border border-rose-200 p-4 text-xs text-rose-700 font-semibold">
                {trackError}
              </div>
            )}

            {!loadingTrack && !trackError && trackSearched && trackedInquiries.length === 0 && (
              <div className="rounded-2xl bg-white border border-neutral-200 p-8 text-center shadow-sm">
                <p className="text-sm font-bold text-neutral-900">
                  No pickup requests found for +91 {trackPhone}
                </p>
                <p className="text-xs text-neutral-500 mt-1">
                  Double-check your 10-digit mobile number or book a new pickup above.
                </p>
              </div>
            )}

            {!loadingTrack &&
              !trackError &&
              trackedInquiries.map((inq) => {
                const dateLabel = new Date(inq.preferredDate).toLocaleDateString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                });
                const pickupTask = inq.order?.deliveryTasks?.find((t) => t.type === 'PICKUP');
                const dropTask = inq.order?.deliveryTasks?.find((t) => t.type === 'DROP');
                const liveStage =
                  inq.status === 'PENDING'
                    ? 'Awaiting Store Approval'
                    : inq.status === 'REJECTED'
                      ? `Declined${inq.rejectionReason ? ` · ${inq.rejectionReason}` : ''}`
                      : dropTask?.status === 'COMPLETED' || inq.order?.status === 'DELIVERED'
                        ? 'Delivered'
                        : dropTask
                          ? `Out for Drop (${dropTask.slotWindow})`
                          : inq.order?.status === 'READY'
                            ? 'Ready for Delivery / Pickup'
                            : pickupTask?.status === 'COMPLETED'
                              ? 'Bag Picked Up · Processing'
                              : 'Pickup Confirmed';

                return (
                  <div
                    key={inq.id}
                    className="rounded-2xl bg-white border border-neutral-200 p-5 shadow-sm space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-sm font-bold text-neutral-950">{inq.tenant.name}</h3>
                          {inq.order?.orderNumber && (
                            <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                              {inq.order.orderNumber}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-neutral-500 mt-0.5">
                          {dateLabel} · {inq.slotWindow} · {inq.pincode}
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                          inq.status === 'REJECTED'
                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                            : inq.status === 'PENDING'
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }`}
                      >
                        {liveStage}
                      </span>
                    </div>

                    {inq.order?.publicToken ? (
                      <button
                        type="button"
                        onClick={() =>
                          navigateTo(`/track/${encodeURIComponent(inq.order!.publicToken)}`)
                        }
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-neutral-950 hover:bg-[var(--vd-accent,#4f46e5)] text-white text-xs font-semibold transition"
                      >
                        <span>Track Live Order &amp; Bill</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <p className="text-xs text-neutral-500">
                        {inq.status === 'PENDING'
                          ? 'Your live order tracker will activate as soon as the store confirms your slot.'
                          : 'You can book another slot with a nearby store.'}
                      </p>
                    )}
                  </div>
                );
              })}
          </section>
        )}

        {/* Results Region */}
        {mode === 'PINCODE' && (
          <section
            aria-live="polite"
            className="mt-7 max-w-xl mx-auto space-y-3 min-h-[120px]"
          >
            {loading && (
              <div className="space-y-3">
                {[1, 2].map((n) => (
                  <div
                    key={n}
                    className="rounded-2xl bg-white border border-neutral-200 p-5 animate-pulse flex items-center justify-between gap-4"
                  >
                    <div className="space-y-2 flex-1">
                      <div className="h-4 w-40 bg-neutral-200 rounded" />
                      <div className="h-3 w-56 bg-neutral-100 rounded" />
                    </div>
                    <div className="h-9 w-28 bg-neutral-200 rounded-xl" />
                  </div>
                ))}
              </div>
            )}

            {!loading && error && (
              <div className="rounded-2xl bg-white border border-rose-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
                <div className="flex items-start gap-3">
                  <span className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                    <AlertCircle className="w-4 h-4" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-neutral-950">
                      Couldn’t load stores right now
                    </p>
                    <p className="text-xs text-neutral-600 mt-0.5">{error}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void runSearch(pincode, true)}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-semibold transition shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Retry
                </button>
              </div>
            )}

            {!loading && !error && searchedPin && stores.length === 0 && (
              <div className="rounded-2xl bg-white border border-neutral-200 p-8 text-center shadow-sm">
                <p className="text-sm font-bold text-neutral-900">
                  No pickup stores found in {searchedPin} yet
                </p>
                <p className="text-xs text-neutral-500 mt-1">
                  Try another nearby pincode above, or switch to Store Code if you have one.
                </p>
              </div>
            )}

            {!loading && !error && stores.length > 0 && (
              <>
                <div className="flex items-center justify-between px-1">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                    {stores.length} store{stores.length === 1 ? '' : 's'} serving {searchedPin}
                  </h2>
                </div>

                {stores.map((store) => (
                  <div
                    key={store.id}
                    className="group rounded-2xl bg-white border border-neutral-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-[var(--vd-accent,#4f46e5)] transition shadow-sm"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="w-10 h-10 rounded-xl bg-neutral-100 text-[var(--vd-accent,#4f46e5)] flex items-center justify-center shrink-0">
                        <Store className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-base font-bold text-neutral-950 truncate">
                            {store.name}
                          </h3>
                          <span className="px-2 py-0.5 rounded-md bg-neutral-100 text-[10px] font-bold text-neutral-600">
                            {store.storeCode}
                          </span>
                        </div>
                        {store.address && (
                          <p className="text-xs text-neutral-600 mt-0.5 truncate">
                            {store.address}
                          </p>
                        )}
                        <p className="text-xs text-neutral-500 mt-1 inline-flex items-center gap-1.5">
                          <Phone className="w-3 h-3" /> +91 {store.phone}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => openStore(store.storeCode)}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-neutral-950 group-hover:bg-[var(--vd-accent,#4f46e5)] text-white text-sm font-semibold transition shrink-0"
                    >
                      Book Pickup
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </>
            )}
          </section>
        )}

        {/* Lightweight Trust Strip */}
        <div className="mt-10 pt-6 border-t border-neutral-200/70 max-w-xl mx-auto grid grid-cols-1 sm:grid-cols-3 gap-4 text-center sm:text-left">
          <div className="flex sm:flex-col items-center sm:items-start justify-center gap-2 sm:gap-1">
            <Clock className="w-4 h-4 text-[var(--vd-accent,#4f46e5)] shrink-0" />
            <div className="text-xs">
              <span className="font-semibold text-neutral-900">Flexible slots</span>
              <span className="hidden sm:block text-neutral-500">Morning, afternoon &amp; evening</span>
            </div>
          </div>
          <div className="flex sm:flex-col items-center sm:items-start justify-center gap-2 sm:gap-1">
            <Truck className="w-4 h-4 text-[var(--vd-accent,#4f46e5)] shrink-0" />
            <div className="text-xs">
              <span className="font-semibold text-neutral-900">Doorstep pickup</span>
              <span className="hidden sm:block text-neutral-500">Collected from your home</span>
            </div>
          </div>
          <div className="flex sm:flex-col items-center sm:items-start justify-center gap-2 sm:gap-1">
            <Sparkles className="w-4 h-4 text-[var(--vd-accent,#4f46e5)] shrink-0" />
            <div className="text-xs">
              <span className="font-semibold text-neutral-900">Pay on delivery</span>
              <span className="hidden sm:block text-neutral-500">Cash or UPI after cleaning</span>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};