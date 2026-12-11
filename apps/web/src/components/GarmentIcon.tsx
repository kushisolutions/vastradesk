import React, { useEffect, useState } from 'react';

export interface GarmentIconProps {
  garmentName?: string;
  categoryName?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const GARMENT_ASSET_CACHE_NAME = 'vastradesk-garment-assets-v1';
const cachedAssetSrcMap = new Map<string, string>();
const inFlightAssetLoads = new Map<string, Promise<string>>();

async function resolveCachedGarmentAsset(assetPath: string): Promise<string> {
  const cleanPath = String(assetPath || '').trim();
  if (!cleanPath) return '';

  const memHit = cachedAssetSrcMap.get(cleanPath);
  if (memHit) return memHit;

  const inflight = inFlightAssetLoads.get(cleanPath);
  if (inflight) return inflight;

  const loadPromise = (async () => {
    try {
      if (typeof window !== 'undefined' && 'caches' in window) {
        const cache = await window.caches.open(GARMENT_ASSET_CACHE_NAME);
        const existing = await cache.match(cleanPath);
        if (existing) {
          const blob = await existing.blob();
          const objectUrl = URL.createObjectURL(blob);
          cachedAssetSrcMap.set(cleanPath, objectUrl);
          return objectUrl;
        }

        const resp = await fetch(cleanPath, { cache: 'force-cache' });
        if (resp.ok) {
          await cache.put(cleanPath, resp.clone());
          const blob = await resp.blob();
          const objectUrl = URL.createObjectURL(blob);
          cachedAssetSrcMap.set(cleanPath, objectUrl);
          return objectUrl;
        }
      }
    } catch {
      // Fallback to direct asset path if CacheStorage or blob conversion isn't available
    }

    cachedAssetSrcMap.set(cleanPath, cleanPath);
    return cleanPath;
  })().finally(() => {
    inFlightAssetLoads.delete(cleanPath);
  });

  inFlightAssetLoads.set(cleanPath, loadPromise);
  return loadPromise;
}

function getAssetSlug(text: string): string {
  if (text.includes('formal shirt')) return 'formal-shirt';
  if (text.includes('shirt') || text.includes('t-shirt') || text.includes('polo')) return 'shirt';
  if (
    text.includes('trouser') ||
    text.includes('jean') ||
    text.includes('chino') ||
    text.includes('pant')
  ) {
    return 'jeans';
  }
  if (text.includes('suit') || text.includes('blazer') || text.includes('coat')) return 'suit';
  if (text.includes('kurta') || text.includes('pyjama')) return 'kurta';
  if (text.includes('saree')) return 'saree';
  if (text.includes('lehenga') || text.includes('gown') || text.includes('dress')) return 'lehenga';
  if (text.includes('salwar') || text.includes('kurti')) return 'salwar';
  if (text.includes('bed') || text.includes('blanket') || text.includes('comforter')) {
    return 'bedsheet';
  }
  if (text.includes('sneaker') || text.includes('shoe') || text.includes('bag')) return 'sneaker';
  return 'shirt';
}

export const GarmentIcon: React.FC<GarmentIconProps> = ({
  garmentName = '',
  categoryName = '',
  size = 'md',
  className = '',
}) => {
  const text = `${garmentName} ${categoryName}`.toLowerCase();
  const slug = getAssetSlug(text);
  const assetPath = `/garments/${slug}.png`;

  const [imgFailed, setImgFailed] = useState(false);
  const [imgSrc, setImgSrc] = useState<string>(
    () => cachedAssetSrcMap.get(assetPath) || assetPath,
  );

  useEffect(() => {
    setImgFailed(false);
    const cached = cachedAssetSrcMap.get(assetPath);
    if (cached) {
      setImgSrc(cached);
      return;
    }

    let cancelled = false;
    setImgSrc(assetPath);
    void resolveCachedGarmentAsset(assetPath).then((resolved) => {
      if (!cancelled && resolved) {
        setImgSrc(resolved);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [assetPath]);

  const defaultBoxSize =
    size === 'sm'
      ? 'w-9 h-9 rounded-lg'
      : size === 'xl'
        ? 'w-24 h-24 sm:w-28 sm:h-28 rounded-2xl'
        : size === 'lg'
          ? 'w-14 h-14 rounded-2xl'
          : 'w-12 h-12 rounded-xl';

  const svgSize =
    size === 'xl' ? 'w-16 h-16' : size === 'lg' ? 'w-11 h-11' : 'w-9 h-9';

  const renderColoredSvg = () => {
    if (slug === 'saree') {
      return (
        <svg viewBox="0 0 48 48" className={svgSize} fill="none">
          <path
            d="M15 9h18l4 30H11L15 9z"
            fill="#facc15"
            stroke="#a16207"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M24 9l-5 30M24 9l7 30" stroke="#dc2626" strokeWidth="2.6" />
          <path d="M11 33h26" stroke="#7f1d1d" strokeWidth="2.4" />
        </svg>
      );
    }

    if (slug === 'lehenga') {
      return (
        <svg viewBox="0 0 48 48" className={svgSize} fill="none">
          <path
            d="M18 9h12l-2 9 9 21H11l9-21-2-9z"
            fill="#f472b6"
            stroke="#9d174d"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M18 18h12" stroke="#fde047" strokeWidth="2.4" />
          <circle cx="24" cy="28" r="2" fill="#fef08a" />
        </svg>
      );
    }

    if (slug === 'salwar' || slug === 'kurta') {
      return (
        <svg viewBox="0 0 48 48" className={svgSize} fill="none">
          <path
            d="M16 10h16l5 6-3.5 3.5L31 17v22H17V17l-2.5 2.5L11 16l5-6z"
            fill="#a855f7"
            stroke="#581c87"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M24 10v9" stroke="#f3e8ff" strokeWidth="2" />
        </svg>
      );
    }

    if (slug === 'jeans') {
      return (
        <svg viewBox="0 0 48 48" className={svgSize} fill="none">
          <path
            d="M15 9h18l2.5 30h-8.5L24 21l-3 18h-8.5L15 9z"
            fill="#3b82f6"
            stroke="#1e3a8a"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M15 14h18" stroke="#1e293b" strokeWidth="1.8" />
          <path d="M24 14v7" stroke="#1e293b" strokeWidth="1.6" />
        </svg>
      );
    }

    if (slug === 'suit') {
      return (
        <svg viewBox="0 0 48 48" className={svgSize} fill="none">
          <path
            d="M16 9l8 5 8-5 5 6-2.5 24h-25L11 15l5-6z"
            fill="#334155"
            stroke="#0f172a"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M24 14v25" stroke="#f8fafc" strokeWidth="2" />
          <path d="M20 10l4 8 4-8" fill="#e2e8f0" />
        </svg>
      );
    }

    if (slug === 'bedsheet') {
      return (
        <svg viewBox="0 0 48 48" className={svgSize} fill="none">
          <rect
            x="8"
            y="15"
            width="32"
            height="20"
            rx="4"
            fill="#38bdf8"
            stroke="#0369a1"
            strokeWidth="1.8"
          />
          <rect
            x="12"
            y="11"
            width="11"
            height="6"
            rx="2"
            fill="#f0f9ff"
            stroke="#0369a1"
            strokeWidth="1.5"
          />
          <path d="M8 24h32" stroke="#0284c7" strokeWidth="2" />
        </svg>
      );
    }

    if (slug === 'sneaker') {
      return (
        <svg viewBox="0 0 48 48" className={svgSize} fill="none">
          <path
            d="M10 25l8-8 5 5 12 4c2.8.9 4 3 4 5.5V35H10V25z"
            fill="#fb923c"
            stroke="#9a3412"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M10 35h29" stroke="#1e293b" strokeWidth="2.6" />
        </svg>
      );
    }

    const shirtFill = slug === 'formal-shirt' ? '#dbeafe' : '#3b82f6';
    const shirtStroke = slug === 'formal-shirt' ? '#1d4ed8' : '#1e40af';

    return (
      <svg viewBox="0 0 48 48" className={svgSize} fill="none">
        <path
          d="M15.5 10L24 14.5 32.5 10 39.5 16l-4 5.5L32 19.5V39H16V19.5l-3.5 2-4-5.5 7-6z"
          fill={shirtFill}
          stroke={shirtStroke}
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path d="M24 14.5V39" stroke={shirtStroke} strokeWidth="1.5" />
      </svg>
    );
  };

  return (
    <div
      className={`${className || defaultBoxSize} bg-slate-50/90 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700 flex items-center justify-center shrink-0 overflow-hidden`}
      aria-hidden="true"
    >
      {!imgFailed ? (
        <img
          src={imgSrc}
          alt={garmentName || 'Garment'}
          loading="eager"
          decoding="async"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain p-1.5"
        />
      ) : (
        renderColoredSvg()
      )}
    </div>
  );
};

export default GarmentIcon;