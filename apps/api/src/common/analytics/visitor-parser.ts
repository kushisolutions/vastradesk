import * as net from 'net';
import { runtimeCache } from '../cache/runtime-cache';

export interface ParsedVisitorAgent {
  deviceType: 'Mobile' | 'Tablet' | 'Desktop';
  deviceModel: string;
  osName: string;
  browserName: string;
}

export interface IpGeoLocation {
  locationLabel: string | null;
  locationUrl: string | null;
  latitude: number | null;
  longitude: number | null;
}

function normalizeIpToken(raw: string): string {
  let ip = String(raw || '').trim().replace(/^["'\[]+|["'\]]+$/g, '');
  if (!ip) return '';
  if (ip.startsWith('::ffff:')) {
    ip = ip.slice(7);
  }
  // Strip IPv4 port suffix if present (e.g. "49.205.1.2:54321")
  if (/^\d{1,3}(\.\d{1,3}){3}:\d+$/.test(ip)) {
    ip = ip.split(':')[0];
  }
  if (ip === '::1') return '127.0.0.1';
  return net.isIP(ip) ? ip.slice(0, 80) : '';
}

export function isPrivateOrLocalIp(ipRaw: string): boolean {
  const ip = normalizeIpToken(ipRaw);
  if (!ip) return true;
  if (ip === '127.0.0.1' || ip === '0.0.0.0' || ip === '::1') return true;
  if (ip.startsWith('10.') || ip.startsWith('192.168.') || ip.startsWith('169.254.')) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)) return true;
  if (/^100\.(6[4-9]|[7-9]\d|1[0-1]\d|12[0-7])\./.test(ip)) return true; // CGNAT
  const lower = ip.toLowerCase();
  if (lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80:')) return true;
  return false;
}

export function extractClientIp(req: any): string {
  const headers = req?.headers || {};
  const candidates: string[] = [];

  const singleHeaders = [
    headers['cf-connecting-ip'],
    headers['true-client-ip'],
    headers['x-client-ip'],
    headers['fly-client-ip'],
    headers['fastly-client-ip'],
    headers['x-real-ip'],
  ];
  for (const val of singleHeaders) {
    const ip = normalizeIpToken(String(val || ''));
    if (ip) candidates.push(ip);
  }

  const forwardedFor = String(headers['x-forwarded-for'] || '');
  if (forwardedFor) {
    for (const part of forwardedFor.split(',')) {
      const ip = normalizeIpToken(part);
      if (ip) candidates.push(ip);
    }
  }

  const forwardedStd = String(headers['forwarded'] || '');
  if (forwardedStd) {
    const matches = forwardedStd.matchAll(/for=([^;,\s]+)/gi);
    for (const m of matches) {
      const ip = normalizeIpToken(m[1]);
      if (ip) candidates.push(ip);
    }
  }

  const fallbackIps = [
    req?.ip,
    req?.socket?.remoteAddress,
    req?.connection?.remoteAddress,
  ];
  for (const val of fallbackIps) {
    const ip = normalizeIpToken(String(val || ''));
    if (ip) candidates.push(ip);
  }

  const firstPublic = candidates.find((ip) => !isPrivateOrLocalIp(ip));
  if (firstPublic) return firstPublic;
  return candidates[0] || 'Unknown';
}

export function isValidPublicIp(ipRaw: string): string | null {
  const normalized = normalizeIpToken(ipRaw);
  if (!normalized || isPrivateOrLocalIp(normalized)) return null;
  return normalized;
}

export function buildExactMapsUrl(lat: number, lon: number): string {
  return `https://www.google.com/maps?q=${lat.toFixed(6)},${lon.toFixed(6)}`;
}

function buildMapsUrl(lat: number | null, lon: number | null, label: string | null): string | null {
  if (
    typeof lat === 'number' &&
    typeof lon === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lon)
  ) {
    return buildExactMapsUrl(lat, lon);
  }
  if (label) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(label)}`;
  }
  return null;
}

export async function resolveIpGeoLocation(
  ipAddress: string,
  reqHeaders?: Record<string, any>,
): Promise<IpGeoLocation> {
  // 1. Zero-latency reverse-proxy geo headers if provided by Cloudflare or Vercel
  const h = reqHeaders || {};
  const cfLat = Number(h['cf-iplatitude'] ?? h['x-vercel-ip-latitude']);
  const cfLon = Number(h['cf-iplongitude'] ?? h['x-vercel-ip-longitude']);
  const headerCity = String(h['cf-ipcity'] || h['x-vercel-ip-city'] || '').trim();
  const headerRegion = String(h['cf-region'] || h['x-vercel-ip-country-region'] || '').trim();
  const headerCountry = String(h['cf-ipcountry'] || h['x-vercel-ip-country'] || '').trim();
  if (Number.isFinite(cfLat) && Number.isFinite(cfLon) && (cfLat !== 0 || cfLon !== 0)) {
    const labelParts = [headerCity, headerRegion, headerCountry].filter(Boolean);
    const label = labelParts.length > 0 ? labelParts.join(', ') : null;
    return {
      locationLabel: label,
      locationUrl: buildMapsUrl(cfLat, cfLon, label),
      latitude: cfLat,
      longitude: cfLon,
    };
  }

  const cleanIp = normalizeIpToken(ipAddress);
  if (!cleanIp || isPrivateOrLocalIp(cleanIp)) {
    return { locationLabel: null, locationUrl: null, latitude: null, longitude: null };
  }

  return runtimeCache.getOrLoad<IpGeoLocation>(
    `analytics:geo:${cleanIp}`,
    24 * 60 * 60 * 1000,
    async () => {
      // Primary: ipwho.is (HTTPS, fast, no API key required)
      try {
        const res = await fetch(`https://ipwho.is/${encodeURIComponent(cleanIp)}`, {
          signal: AbortSignal.timeout(1600),
        });
        if (res.ok) {
          const data: any = await res.json();
          if (data?.success !== false) {
            const lat = Number.isFinite(Number(data?.latitude)) ? Number(data.latitude) : null;
            const lon = Number.isFinite(Number(data?.longitude)) ? Number(data.longitude) : null;
            const parts = [data?.city, data?.region, data?.country_code].filter(Boolean);
            const label = parts.length > 0 ? parts.join(', ') : null;
            const url = buildMapsUrl(lat, lon, label);
            if (url || label) {
              return { locationLabel: label, locationUrl: url, latitude: lat, longitude: lon };
            }
          }
        }
      } catch {
        // Fallback below
      }

      // Fallback: ipapi.co
      try {
        const res = await fetch(`https://ipapi.co/${encodeURIComponent(cleanIp)}/json/`, {
          signal: AbortSignal.timeout(1600),
        });
        if (res.ok) {
          const data: any = await res.json();
          if (!data?.error) {
            const lat = Number.isFinite(Number(data?.latitude)) ? Number(data.latitude) : null;
            const lon = Number.isFinite(Number(data?.longitude)) ? Number(data.longitude) : null;
            const parts = [data?.city, data?.region, data?.country_code].filter(Boolean);
            const label = parts.length > 0 ? parts.join(', ') : null;
            const url = buildMapsUrl(lat, lon, label);
            if (url || label) {
              return { locationLabel: label, locationUrl: url, latitude: lat, longitude: lon };
            }
          }
        }
      } catch {
        // Silent failure
      }

      return { locationLabel: null, locationUrl: null, latitude: null, longitude: null };
    },
  );
}

export function parseVisitorUserAgent(
  uaRaw?: string,
  screenWidth?: number | null,
  deviceHint?: string,
): ParsedVisitorAgent {
  const ua = String(uaRaw || '');
  const lower = ua.toLowerCase();

  let osName = 'Unknown';
  if (/iphone|ipad|ipod/.test(lower)) {
    osName = 'iOS';
  } else if (/android/.test(lower)) {
    osName = 'Android';
  } else if (/windows nt|win32|win64/.test(lower)) {
    osName = 'Windows';
  } else if (/mac os x|macintosh/.test(lower)) {
    osName = 'macOS';
  } else if (/cros/.test(lower)) {
    osName = 'ChromeOS';
  } else if (/linux/.test(lower)) {
    osName = 'Linux';
  }

  let browserName = 'Browser';
  if (/edg\/|edga\/|edgios\//.test(lower)) {
    browserName = 'Edge';
  } else if (/opr\/|opera/.test(lower)) {
    browserName = 'Opera';
  } else if (/samsungbrowser/.test(lower)) {
    browserName = 'Samsung Internet';
  } else if (/firefox|fxios/.test(lower)) {
    browserName = 'Firefox';
  } else if (/crios|chrome/.test(lower)) {
    browserName = 'Chrome';
  } else if (/safari/.test(lower) && !/chrome|crios|android/.test(lower)) {
    browserName = 'Safari';
  }

  const hint = String(deviceHint || '').toLowerCase();
  const isTabletUa =
    /ipad|tablet|playbook|silk/.test(lower) ||
    (/android/.test(lower) && !/mobile/.test(lower)) ||
    hint === 'tablet';
  const isMobileUa =
    !isTabletUa &&
    (/iphone|ipod|blackberry|iemobile|opera mini|mobile/.test(lower) ||
      (/android/.test(lower) && /mobile/.test(lower)) ||
      hint === 'mobile');

  let deviceType: 'Mobile' | 'Tablet' | 'Desktop' = 'Desktop';
  if (isTabletUa) {
    deviceType = 'Tablet';
  } else if (isMobileUa) {
    deviceType = 'Mobile';
  } else if (
    hint === 'tablet' ||
    (osName === 'macOS' && typeof screenWidth === 'number' && screenWidth >= 768 && screenWidth <= 1180 && hint === 'touch')
  ) {
    deviceType = 'Tablet';
  }

  let deviceModel = 'Desktop / Laptop';
  if (deviceType === 'Mobile') {
    if (/iphone/.test(lower)) deviceModel = 'iPhone';
    else if (/ipod/.test(lower)) deviceModel = 'iPod';
    else if (/android/.test(lower)) deviceModel = 'Android Phone';
    else deviceModel = 'Mobile Phone';
  } else if (deviceType === 'Tablet') {
    if (/ipad/.test(lower) || osName === 'macOS') deviceModel = 'iPad';
    else if (/android/.test(lower)) deviceModel = 'Android Tablet';
    else deviceModel = 'Tablet';
  } else {
    if (osName === 'macOS') deviceModel = 'Mac / MacBook';
    else if (osName === 'Windows') deviceModel = 'Windows PC / Laptop';
    else if (osName === 'ChromeOS') deviceModel = 'Chromebook';
    else if (osName === 'Linux') deviceModel = 'Linux PC';
  }

  return { deviceType, deviceModel, osName, browserName };
}
