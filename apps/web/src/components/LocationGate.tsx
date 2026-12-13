import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, MapPin, ShieldAlert, RefreshCw } from 'lucide-react';
import { VastraDeskWordmark } from './VastraDeskWordmark';

export interface DeviceLocationFix {
  latitude: number;
  longitude: number;
  accuracy?: number;
  capturedAt: number;
}

const GEO_CACHE_KEY = 'vd_geo_fix';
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
  } catch {
    // Ignore
  }
}

function clearCachedGeoFix(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(GEO_CACHE_KEY);
  } catch {
    // Ignore
  }
}

export const LocationGate: React.FC<{
  onLocationGranted: (fix: DeviceLocationFix) => void;
  children: React.ReactNode;
}> = ({ onLocationGranted, children }) => {
  const [status, setStatus] = useState<'checking' | 'granted' | 'blocked'>('checking');
  const [errorReason, setErrorReason] = useState<string>('');
  const [requesting, setRequesting] = useState(false);

  const requestDeviceLocation = useCallback(
    (backgroundRefresh = false) => {
      if (typeof window === 'undefined' || !('geolocation' in navigator)) {
        clearCachedGeoFix();
        setStatus('blocked');
        setErrorReason(
          'Your browser or device does not support location services. Please open VastraDesk on a modern browser with GPS enabled.',
        );
        return;
      }

      if (!backgroundRefresh) {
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
          setStatus('granted');
          setErrorReason('');
          setRequesting(false);
        },
        (err) => {
          if (backgroundRefresh && err.code !== err.PERMISSION_DENIED) {
            // Keep existing granted session if background high-accuracy refresh merely timed out
            setRequesting(false);
            return;
          }
          clearCachedGeoFix();
          setStatus('blocked');
          setRequesting(false);
          if (err.code === err.PERMISSION_DENIED) {
            setErrorReason(
              'Location permission was denied. Enable Location Access for this site in your browser / device settings, then tap Retry.',
            );
          } else if (err.code === err.POSITION_UNAVAILABLE) {
            setErrorReason(
              'Device GPS / Location Services appear turned off. Turn on Location on your phone or laptop and try again.',
            );
          } else if (err.code === err.TIMEOUT) {
            setErrorReason(
              'Could not get a GPS fix in time. Make sure Location Services are turned on and tap Retry.',
            );
          } else {
            setErrorReason('Location access is required to continue.');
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

  useEffect(() => {
    let active = true;
    let permStatusObj: PermissionStatus | null = null;

    const init = async () => {
      if (typeof window === 'undefined' || !('geolocation' in navigator)) {
        setStatus('blocked');
        setErrorReason('Location services are required and not supported in this browser.');
        return;
      }

      const cached = readCachedGeoFix();

      if (navigator.permissions && typeof navigator.permissions.query === 'function') {
        try {
          permStatusObj = await navigator.permissions.query({
            name: 'geolocation' as PermissionName,
          });
          if (!active) return;

          permStatusObj.onchange = () => {
            if (!active || !permStatusObj) return;
            if (permStatusObj.state === 'denied') {
              clearCachedGeoFix();
              setStatus('blocked');
              setErrorReason(
                'Location permission was turned off. Enable Location Access to continue using VastraDesk.',
              );
            } else if (permStatusObj.state === 'granted') {
              requestDeviceLocation(false);
            }
          };

          if (permStatusObj.state === 'denied') {
            clearCachedGeoFix();
            setStatus('blocked');
            setErrorReason(
              'Location permission is blocked in your browser. Allow Location Access in site settings and tap Retry.',
            );
            return;
          }

          if (permStatusObj.state === 'granted' && cached) {
            onLocationGranted(cached);
            setStatus('granted');
            requestDeviceLocation(true);
            return;
          }
        } catch {
          // Permissions API not supported on older iOS WebViews; fall through
        }
      }

      if (cached) {
        onLocationGranted(cached);
        setStatus('granted');
        requestDeviceLocation(true);
        return;
      }

      requestDeviceLocation(false);
    };

    void init();

    return () => {
      active = false;
      if (permStatusObj) permStatusObj.onchange = null;
    };
  }, [onLocationGranted, requestDeviceLocation]);

  if (status === 'granted') {
    return <>{children}</>;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-indigo-50/40 to-slate-100 text-slate-900 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white border border-slate-200/90 rounded-3xl shadow-xl p-6 sm:p-8 space-y-5 text-center">
        <div className="flex items-center justify-center gap-2.5">
          <img
            src="/favicon.svg"
            alt="VastraDesk"
            className="w-9 h-9 rounded-xl object-contain shrink-0"
          />
          <span className="text-lg tracking-tight">
            <VastraDeskWordmark />
          </span>
        </div>

        <div className="mx-auto w-14 h-14 rounded-2xl bg-indigo-50 border border-indigo-200/80 text-[#4F46E5] flex items-center justify-center">
          {status === 'checking' ? (
            <Loader2 className="w-7 h-7 animate-spin" />
          ) : (
            <MapPin className="w-7 h-7" />
          )}
        </div>

        <div className="space-y-2">
          <h1 className="text-lg sm:text-xl font-extrabold text-slate-900">
            {status === 'checking'
              ? 'Verifying Device Location...'
              : 'Location Access Required'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            {status === 'checking'
              ? 'Please tap "Allow" when your browser asks for location permission to continue to VastraDesk.'
              : 'Device location must be enabled to access VastraDesk. Users without location permission cannot enter the site.'}
          </p>
        </div>

        {status === 'blocked' && errorReason && (
          <div className="rounded-2xl bg-amber-50 border border-amber-200/80 p-3.5 text-left flex items-start gap-2.5 text-xs text-amber-900">
            <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>{errorReason}</span>
          </div>
        )}

        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            disabled={requesting}
            onClick={() => requestDeviceLocation(false)}
            className="w-full py-3 px-4 rounded-2xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-sm disabled:opacity-60 transition"
          >
            {requesting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <RefreshCw className="w-4 h-4" />
            )}
            <span>
              {requesting
                ? 'Requesting Location...'
                : status === 'checking'
                  ? 'Allow Location & Continue'
                  : 'Enable Location & Retry'}
            </span>
          </button>

          <p className="text-[11px] text-slate-400 leading-relaxed">
            On iPhone/Android: ensure GPS/Location Services is ON and set browser site Location permission to <strong>Allow</strong>.
          </p>
        </div>
      </div>
    </div>
  );
};
