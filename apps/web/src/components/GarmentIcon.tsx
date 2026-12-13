import { useEffect, useState } from 'react';
import {
  DEFAULT_GARMENT_FALLBACK_IMAGE,
  resolveGarmentImageUrl,
} from '../lib/garmentCatalogMedia';



export function GarmentIcon({
  name,
  garmentName,
  categoryName,
  imageUrl,
  slug,
  size = 'md',
  className,
}: {
  name?: string;
  garmentName?: string;
  categoryName?: string;
  imageUrl?: string | null;
  slug?: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}) {
  const resolvedName = (name || garmentName || categoryName || 'Garment').trim();
  const sizeClass =
    className ||
    (size === 'sm' ? 'w-10 h-10' : size === 'lg' ? 'w-16 h-16' : 'w-12 h-12');

  const [hasError, setHasError] = useState(false);
  const [usedFallback, setUsedFallback] = useState(false);
  const targetUrl = resolveGarmentImageUrl(resolvedName, imageUrl, slug);
  const displayUrl = usedFallback ? DEFAULT_GARMENT_FALLBACK_IMAGE : targetUrl;

  useEffect(() => {
    setHasError(false);
    setUsedFallback(false);
  }, [targetUrl]);

  if (hasError) {
    return (
      <div
        className={`${sizeClass} rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-400 shrink-0`}
        title={resolvedName}
      >
        <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="M9 5l3 2 3-2 4 2.5-1.5 3.5L16 10.5V19H8v-8.5L6.5 11 5 7.5 9 5z" />
        </svg>
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-xl bg-white border border-slate-100 flex items-center justify-center overflow-hidden shadow-xs shrink-0`}
    >
      <img
        src={displayUrl}
        alt={resolvedName}
        loading="lazy"
        decoding="async"
        onError={() => {
          if (!usedFallback && targetUrl !== DEFAULT_GARMENT_FALLBACK_IMAGE) {
            setUsedFallback(true);
          } else {
            setHasError(true);
          }
        }}
        className="w-full h-full object-contain transition-transform duration-200 hover:scale-105"
      />
    </div>
  );
}
