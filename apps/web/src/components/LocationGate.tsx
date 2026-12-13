import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, MapPin, X } from 'lucide-react';
import { VastraDeskWordmark } from './VastraDeskWordmark';

export interface DeviceLocationFix {
  latitude: number;
  longitude: number;
  accuracy?: number;
  capturedAt: number;
}

const GEO_CACHE_KEY = 'vd_geo_fix';
const GEO_DISMISSED_KEY = 'vd_geo_prompt_dismissed';
const GEO_CACHE_TTL_MS = 20 * 60 * 1000;

function readCachedGeoFix(): DeviceLocationFix | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(GEO_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      typeof parsed?.latitude === 'number' &&
      typeof parsed?.longitude === 'number' &&
      typeof parsed?.capturedAt === 'number' &&
      Date.now() - parsed.capturedAt < GEO_CACHE_TTL_MS
    ) {
      return parsed;
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

function saveCachedGeoFix(fix: DeviceLocationFix): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(GEO_CACHE_KEY, JSON.stringify(fix));
    window.sessionStorage.removeItem(GEO_DISMISSED_KEY);
  } catch {
    // Ignore
  }
}

function isPromptDismissed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(GEO_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

function markPromptDismissed(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(GEO_DISMISSED_KEY, '1');
  } catch {
    // Ignore
  }
}

export const LocationGate: React.FC<{
  onLocationGranted: (fix: DeviceLocationFix | null) => void;
  children: React.ReactNode;
}> = ({ onLocationGranted, children }) => {
  const [showPrompt, setShowPrompt] = useState(false);
  const [requesting, setRequesting] = useState(false);

  const requestDeviceLocation = useCallback(
    (silent = false) => {
      if (typeof window === 'undefined' || !('geolocation' in navigator)) {
        markPromptDismissed();
        setShowPrompt(false);
        return;
      }

      if (!silent) {
        setRequesting(true);
      }

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const fix: DeviceLocationFix = {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
            capturedAt: Date.now(),
          };
          saveCachedGeoFix(fix);
          onLocationGranted(fix);
          setShowPrompt(false);
          setRequesting(false);
        },
        () => {
          // User denied or location unavailable — dismiss popup silently and let them use the website freely
          if (!silent) {
            markPromptDismissed();
            setShowPrompt(false);
            setRequesting(false);
          }
        },
        {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 60000,
        },
      );
    },
    [onLocationGranted],
  );

  const handleDismiss = () => {
    markPromptDismissed();
    setShowPrompt(false);
  };

  useEffect(() => {
    let active = true;
    let permStatusObj: PermissionStatus | null = null;

    const init = async () => {
      if (typeof window === 'undefined' || !('geolocation' in navigator)) {
        return;
      }

      const cached = readCachedGeoFix();
      if (cached) {
        onLocationGranted(cached);
      }

      if (navigator.permissions && typeof navigator.permissions.query === 'function') {
        try {
          permStatusObj = await navigator.permissions.query({
            name: 'geolocation' as PermissionName,
          });
          if (!active) return;

          permStatusObj.onchange = () => {
            if (!active || !permStatusObj) return;
            if (permStatusObj.state === 'granted') {
              requestDeviceLocation(true);
            } else if (permStatusObj.state === 'denied') {
              onLocationGranted(null);
              setShowPrompt(false);
            }
          };

          if (permStatusObj.state === 'granted') {
            requestDeviceLocation(true);
            return;
          }

          if (permStatusObj.state === 'denied') {
            setShowPrompt(false);
            return;
          }
        } catch {
          // Permissions API unsupported (e.g. older iOS WebView); fall through
        }
      }

      if (!cached && !isPromptDismissed() && active) {
        setShowPrompt(true);
      }
    };

    void init();

    return () => {
      active = false;
      if (permStatusObj) permStatusObj.onchange = null;
    };
  }, [onLocationGranted, requestDeviceLocation]);

  return (
    <>
      {children}

      {showPrompt && (
        <div
          role="dialog"
          aria-modal="false"
          aria-labelledby="optional-location-title"
          className="fixed inset-0 z-50 bg-slate-950/35 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-3 sm:p-4"
        >
          <div className="max-w-sm w-full bg-white border border-slate-200 rounded-3xl shadow-2xl p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] space-y-4 relative">
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Continue without location"
              className="absolute top-3.5 right-3.5 p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3 pr-6">
              <div className="w-11 h-11 rounded-2xl bg-indigo-50 border border-indigo-200/80 text-[#4F46E5] flex items-center justify-center shrink-0">
                <MapPin className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-slate-400 tracking-tight">
                  <VastraDeskWordmark />
                </p>
                <h2
                  id="optional-location-title"
                  className="text-sm sm:text-base font-extrabold text-slate-900"
                >
                  Enable Device Location?
                </h2>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Allow location access if you would like to share your location while using{' '}
              <VastraDeskWordmark />. This is optional — you can continue browsing even without enabling it.
            </p>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
              <button
                type="button"
                disabled={requesting}
                onClick={() => requestDeviceLocation(false)}
                className="flex-1 py-2.5 px-4 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-xs disabled:opacity-60 transition"
              >
                {requesting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <MapPin className="w-3.5 h-3.5" />
                )}
                <span>{requesting ? 'Requesting...' : 'Enable Location'}</span>
              </button>

              <button
                type="button"
                onClick={handleDismiss}
                className="py-2.5 px-4 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold transition"
              >
                Not Now
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
