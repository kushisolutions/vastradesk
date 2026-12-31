import { useEffect, useRef } from 'react';
import { API_BASE_URL } from './apiClient';
import type { DeviceLocationFix } from '../components/LocationGate';

let inFlightPublicIpPromise: Promise<string | null> | null = null;

async function getSessionPublicIp(): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  try {
    const cached = window.sessionStorage.getItem('vd_public_ip');
    if (cached) return cached;
  } catch {
    // Ignore storage access errors
  }

  if (!inFlightPublicIpPromise) {
    inFlightPublicIpPromise = (async () => {
      const endpoints = [
        'https://api.ipify.org?format=json',
        'https://api64.ipify.org?format=json',
      ];
      for (const url of endpoints) {
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), 1800);
        try {
          const res = await fetch(url, { signal: controller.signal });
          if (!res.ok) continue;
          const data = await res.json();
          const ip = typeof data?.ip === 'string' ? data.ip.trim() : '';
          if (ip) {
            try {
              window.sessionStorage.setItem('vd_public_ip', ip);
            } catch {
              // Ignore
            }
            return ip;
          }
        } catch {
          // Try next endpoint silently
        } finally {
          window.clearTimeout(timer);
        }
      }
      return null;
    })();
  }

  return inFlightPublicIpPromise;
}

function getCachedPublicIpSync(): string | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    return window.sessionStorage.getItem('vd_public_ip') || undefined;
  } catch {
    return undefined;
  }
}

function getCachedGeoCoordsSync(): { latitude?: number; longitude?: number } {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.sessionStorage.getItem('vd_geo_fix');
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (typeof parsed?.latitude === 'number' && typeof parsed?.longitude === 'number') {
      return { latitude: parsed.latitude, longitude: parsed.longitude };
    }
  } catch {
    // Ignore
  }
  return {};
}

function createRandomId(prefix: string): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `${prefix}_${crypto.randomUUID()}`;
    }
  } catch {
    // Fallback below
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function getOrCreateStorageId(storage: Storage | undefined, key: string, prefix: string): string {
  if (!storage) return createRandomId(prefix);
  try {
    const existing = storage.getItem(key);
    if (existing) return existing;
    const created = createRandomId(prefix);
    storage.setItem(key, created);
    return created;
  } catch {
    return createRandomId(prefix);
  }
}

function detectDeviceHint(): 'mobile' | 'tablet' | 'desktop' {
  if (typeof window === 'undefined') return 'desktop';
  const width = window.innerWidth || 1280;
  const hasTouch =
    (typeof navigator !== 'undefined' && (navigator.maxTouchPoints || 0) > 0) ||
    'ontouchstart' in window;
  if (hasTouch && width >= 768 && width <= 1180) {
    return 'tablet';
  }
  if (hasTouch && width < 768) {
    return 'mobile';
  }
  return 'desktop';
}

function measureWindowScrollPercent(): { pct: number; isScrollable: boolean } {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { pct: 0, isScrollable: false };
  }
  const docEl = document.documentElement;
  const scrollHeight = Math.max(docEl?.scrollHeight || 0, document.body?.scrollHeight || 0);
  const viewportHeight = window.innerHeight || docEl?.clientHeight || 0;
  if (scrollHeight <= viewportHeight + 24) {
    return { pct: 0, isScrollable: false };
  }
  const scrollTop = window.scrollY || window.pageYOffset || docEl?.scrollTop || 0;
  const raw = Math.round(((scrollTop + viewportHeight) / scrollHeight) * 100);
  return { pct: Math.max(0, Math.min(100, raw)), isScrollable: true };
}

export function useVisitorAnalytics(
  trackedPath: string,
  userRole?: string | null,
  gpsFix?: DeviceLocationFix | null,
  isAuthenticated = false,
): void {
  const normalizedRole = userRole ? String(userRole).toUpperCase() : 'GUEST';
  const isGuestSession = !isAuthenticated && (normalizedRole === 'GUEST' || !userRole);

  const roleRef = useRef<string>(normalizedRole);
  const gpsRef = useRef<DeviceLocationFix | null>(gpsFix || null);

  useEffect(() => {
    roleRef.current = normalizedRole;
  }, [normalizedRole]);

  useEffect(() => {
    gpsRef.current = gpsFix || null;
  }, [gpsFix]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!isGuestSession) return;

    const cleanPath = (trackedPath || '/').split('?')[0] || '/';
    const visitorId = getOrCreateStorageId(window.localStorage, 'vd_visitor_id', 'v');
    const sessionId = getOrCreateStorageId(window.sessionStorage, 'vd_session_id', 's');
    const visitKey = createRandomId('vk');
    const endpoint = `${API_BASE_URL}/api/v1/public/analytics/visit`;

    let maxScrollDepth = measureWindowScrollPercent().pct;
    let sawScrollableContainer = false;
    let accumulatedMs = 0;
    let visibleSince: number | null =
      document.visibilityState === 'visible' ? Date.now() : null;
    let lastSentDuration = -1;
    let lastSentScroll = -1;
    let lastSentIp: string | undefined = undefined;
    let lastSentLat: number | undefined = undefined;
    let initialSent = false;
    let scrollRafId = 0;
    let mounted = true;
    const mountedAt = Date.now();

    const getElapsedSeconds = (): number => {
      const activeExtra = visibleSince !== null ? Date.now() - visibleSince : 0;
      return Math.max(0, Math.round((accumulatedMs + activeExtra) / 1000));
    };

    const buildPayload = () => {
      const durationSeconds = getElapsedSeconds();
      const winMetric = measureWindowScrollPercent();
      if (!winMetric.isScrollable && !sawScrollableContainer && durationSeconds >= 2) {
        maxScrollDepth = 100;
      } else if (winMetric.pct > maxScrollDepth) {
        maxScrollDepth = winMetric.pct;
      }

      const cachedGeo = getCachedGeoCoordsSync();
      const latitude = gpsRef.current?.latitude ?? cachedGeo.latitude;
      const longitude = gpsRef.current?.longitude ?? cachedGeo.longitude;

      return {
        visitKey,
        visitorId,
        sessionId,
        path: cleanPath,
        referrer: document.referrer || undefined,
        clientIp: getCachedPublicIpSync(),
        latitude,
        longitude,
        screenWidth: window.innerWidth || undefined,
        screenHeight: window.innerHeight || undefined,
        deviceHint: detectDeviceHint(),
        durationSeconds,
        maxScrollDepth,
        fullScrolled: maxScrollDepth >= 90,
        userRole: roleRef.current || 'GUEST',
      };
    };

    const sendTelemetry = (useBeacon = false, force = false) => {
      const payload = buildPayload();
      if (
        !force &&
        payload.durationSeconds === lastSentDuration &&
        payload.maxScrollDepth === lastSentScroll &&
        payload.clientIp === lastSentIp &&
        payload.latitude === lastSentLat
      ) {
        return;
      }
      lastSentDuration = payload.durationSeconds;
      lastSentScroll = payload.maxScrollDepth;
      lastSentIp = payload.clientIp;
      lastSentLat = payload.latitude;
      initialSent = true;

      const serialized = JSON.stringify(payload);
      if (useBeacon && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
        try {
          const blob = new Blob([serialized], { type: 'application/json' });
          if (navigator.sendBeacon(endpoint, blob)) {
            return;
          }
        } catch {
          // Fall through to fetch
        }
      }

      void fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: serialized,
        keepalive: true,
      }).catch(() => {});
    };

    const updateScrollFromEvent = (target: EventTarget | null) => {
      const winMetric = measureWindowScrollPercent();
      if (winMetric.pct > maxScrollDepth) {
        maxScrollDepth = winMetric.pct;
      }
      if (target && target instanceof HTMLElement) {
        const sh = target.scrollHeight;
        const ch = target.clientHeight;
        if (sh > ch + 24 && ch > 80) {
          sawScrollableContainer = true;
          const pct = Math.max(0, Math.min(100, Math.round(((target.scrollTop + ch) / sh) * 100)));
          if (pct > maxScrollDepth) {
            maxScrollDepth = pct;
          }
        }
      }
    };

    const onScroll = (e: Event) => {
      if (scrollRafId) return;
      const target = e.target;
      scrollRafId = window.requestAnimationFrame(() => {
        scrollRafId = 0;
        updateScrollFromEvent(target);
      });
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        if (visibleSince !== null) {
          accumulatedMs += Date.now() - visibleSince;
          visibleSince = null;
        }
        sendTelemetry(true, true);
      } else {
        visibleSince = Date.now();
      }
    };

    const onPageHide = () => {
      if (visibleSince !== null) {
        accumulatedMs += Date.now() - visibleSince;
        visibleSince = null;
      }
      sendTelemetry(true, true);
    };

    const ipPromise = getSessionPublicIp();
    const initialTimer = window.setTimeout(() => {
      if (mounted && !initialSent) {
        sendTelemetry(false, true);
      }
    }, 1000);

    void ipPromise.then(() => {
      if (!mounted || initialSent) return;
      window.clearTimeout(initialTimer);
      sendTelemetry(false, true);
    });

    const heartbeatTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        sendTelemetry(false, false);
      }
    }, 45000);

    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);

    return () => {
      mounted = false;
      window.clearTimeout(initialTimer);
      window.clearInterval(heartbeatTimer);
      if (scrollRafId) window.cancelAnimationFrame(scrollRafId);
      window.removeEventListener('scroll', onScroll, { capture: true });
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
      if (visibleSince !== null) {
        accumulatedMs += Date.now() - visibleSince;
        visibleSince = null;
      }
      // Skip unmount beacon for React StrictMode dev double-mount (< 900ms lifetime)
      if (initialSent && Date.now() - mountedAt >= 900) {
        sendTelemetry(true, false);
      }
    };
  }, [trackedPath, gpsFix?.latitude, gpsFix?.longitude, isGuestSession]);
}