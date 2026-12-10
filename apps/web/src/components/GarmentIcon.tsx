import React, { useState } from 'react';

export interface GarmentIconProps {
  garmentName?: string;
  categoryName?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'tile';
}

function resolveGarmentSlug(text: string): string {
  if (text.includes('formal shirt')) return 'formal-shirt';
  if (text.includes('t-shirt') || text.includes('polo')) return 'shirt';
  if (text.includes('shirt')) return 'formal-shirt';
  if (
    text.includes('trouser') ||
    text.includes('jean') ||
    text.includes('chino') ||
    text.includes('slack') ||
    text.includes('pant')
  ) {
    return 'jeans';
  }
  if (text.includes('suit') || text.includes('blazer') || text.includes('jacket') || text.includes('coat')) {
    return 'suit';
  }
  if (text.includes('kurta') || text.includes('pyjama')) return 'kurta';
  if (text.includes('saree')) return 'saree';
  if (text.includes('lehenga') || text.includes('gown') || text.includes('dress') || text.includes('frock')) {
    return 'lehenga';
  }
  if (text.includes('salwar') || text.includes('kurti')) return 'salwar';
  if (text.includes('blouse')) return 'blouse';
  if (text.includes('dupatta') || text.includes('stole') || text.includes('shawl')) return 'dupatta';
  if (text.includes('bed') || text.includes('blanket') || text.includes('comforter') || text.includes('quilt')) {
    return 'bedsheet';
  }
  if (text.includes('curtain')) return 'curtain';
  if (text.includes('shoe') || text.includes('sneaker') || text.includes('bag') || text.includes('handbag')) {
    return 'handbag';
  }
  return 'formal-shirt';
}

export const GarmentIcon: React.FC<GarmentIconProps> = ({
  garmentName = '',
  categoryName = '',
  size = 'md',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const text = `${garmentName} ${categoryName}`.toLowerCase();
  const slug = resolveGarmentSlug(text);

  if (size === 'tile') {
    return (
      <div className="w-full h-24 rounded-t-xl bg-[#F4F6FA] flex items-center justify-center overflow-hidden p-2">
        {!imgFailed ? (
          <img
            src={`/garments/${slug}.png`}
            alt={garmentName || 'Garment'}
            onError={() => setImgFailed(true)}
            className="h-20 w-20 object-contain drop-shadow-2xs"
          />
        ) : (
          <span className="text-xs font-bold text-indigo-700">
            {(garmentName || 'G').slice(0, 2).toUpperCase()}
          </span>
        )}
      </div>
    );
  }

  const dims =
    size === 'xs'
      ? 'w-7 h-7 rounded-lg'
      : size === 'sm'
      ? 'w-9 h-9 rounded-xl'
      : size === 'lg'
      ? 'w-12 h-12 rounded-2xl'
      : 'w-10 h-10 rounded-xl';

  return (
    <div
      className={`${dims} bg-[#F4F6FA] border border-slate-200/70 flex items-center justify-center shrink-0 overflow-hidden`}
      aria-hidden="true"
    >
      {!imgFailed ? (
        <img
          src={`/garments/${slug}.png`}
          alt={garmentName || 'Garment'}
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain p-1"
        />
      ) : (
        <span className="text-[10px] font-bold text-indigo-700">
          {(garmentName || 'G').slice(0, 2).toUpperCase()}
        </span>
      )}
    </div>
  );
};

export default GarmentIcon;