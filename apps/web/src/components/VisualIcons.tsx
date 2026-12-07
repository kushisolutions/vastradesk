import React from 'react';
import { Sun, Moon } from 'lucide-react';
import { ThemeMode } from '../lib/useTheme';

export const GARMENT_CATEGORIES = [
  'Garments',
  'Indian Wear',
  'Daily Laundry',
  'Home',
  'Accessories',
] as const;

export const SERVICE_TYPES = [
  'Dry Clean',
  'Steam Press',
  'Rolling & Polish',
  'Wash & Fold',
  'Shoe Spa',
  'Stain Removal',
] as const;

export const ThemeToggle: React.FC<{
  theme: ThemeMode;
  onToggle: () => void;
  showLabel?: boolean;
}> = ({ theme, onToggle, showLabel = false }) => {
  const isDark = theme === 'dark';
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/90 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition-all text-xs font-semibold"
    >
      {isDark ? (
        <>
          <Sun className="w-4 h-4 text-amber-400" />
          {showLabel && <span>Light</span>}
        </>
      ) : (
        <>
          <Moon className="w-4 h-4 text-indigo-600" />
          {showLabel && <span>Dark</span>}
        </>
      )}
    </button>
  );
};

export const VastraDeskLogo: React.FC<{ className?: string }> = ({ className = 'w-9 h-9' }) => (
  <svg
    viewBox="0 0 44 44"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-label="VastraDesk Logo"
  >
    <defs>
      <linearGradient id="vdGrad" x1="4" y1="4" x2="40" y2="40" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#4F46E5" />
        <stop offset="100%" stopColor="#7C3AED" />
      </linearGradient>
    </defs>
    <rect width="44" height="44" rx="12" fill="url(#vdGrad)" />
    <path
      d="M22 10.5C20.3 10.5 19 11.7 19 13.3C19 14.5 19.8 15.4 21 15.8L22 16.2V18"
      stroke="#E0E7FF"
      strokeWidth="2.3"
      strokeLinecap="round"
    />
    <path
      d="M10.5 26.2L21.1 18.6C21.6 18.2 22.4 18.2 22.9 18.6L33.5 26.2C34.4 26.8 33.9 28.2 32.8 28.2H11.2C10.1 28.2 9.6 26.8 10.5 26.2Z"
      stroke="#FFFFFF"
      strokeWidth="2.3"
      strokeLinejoin="round"
    />
    <path
      d="M14.5 32.5H29.5"
      stroke="#C7D2FE"
      strokeWidth="2.3"
      strokeLinecap="round"
    />
    <circle cx="32.5" cy="12.5" r="2" fill="#FDE047" />
  </svg>
);

type GarmentKind =
  | 'suit'
  | 'shirt'
  | 'trousers'
  | 'saree'
  | 'lehenga'
  | 'kurta'
  | 'blanket'
  | 'curtain'
  | 'shoes'
  | 'default';

function detectGarmentKind(itemName: string, category?: string): GarmentKind {
  const text = `${itemName} ${category || ''}`.toLowerCase();
  if (text.includes('suit') || text.includes('blazer') || text.includes('coat') || text.includes('jacket')) {
    return 'suit';
  }
  if (text.includes('saree') || text.includes('sari') || text.includes('dupatta') || text.includes('shawl')) {
    return 'saree';
  }
  if (text.includes('lehenga') || text.includes('gown') || text.includes('frock') || text.includes('dress')) {
    return 'lehenga';
  }
  if (text.includes('kurta') || text.includes('sherwani') || text.includes('ethnic')) {
    return 'kurta';
  }
  if (text.includes('trouser') || text.includes('jean') || text.includes('pant') || text.includes('pyjama')) {
    return 'trousers';
  }
  if (text.includes('shirt') || text.includes('t-shirt') || text.includes('top') || text.includes('blouse')) {
    return 'shirt';
  }
  if (text.includes('blanket') || text.includes('quilt') || text.includes('bedsheet') || text.includes('comforter')) {
    return 'blanket';
  }
  if (text.includes('curtain') || text.includes('drape') || text.includes('sofa')) {
    return 'curtain';
  }
  if (text.includes('shoe') || text.includes('sneaker') || text.includes('boot') || text.includes('sandal')) {
    return 'shoes';
  }
  return 'default';
}

const KIND_STYLES: Record<GarmentKind, { bg: string; fg: string }> = {
  suit: {
    bg: 'bg-indigo-50 border-indigo-100 dark:bg-indigo-950/60 dark:border-indigo-800/60',
    fg: '#6366F1',
  },
  shirt: {
    bg: 'bg-sky-50 border-sky-100 dark:bg-sky-950/60 dark:border-sky-800/60',
    fg: '#0EA5E9',
  },
  trousers: {
    bg: 'bg-teal-50 border-teal-100 dark:bg-teal-950/60 dark:border-teal-800/60',
    fg: '#14B8A6',
  },
  saree: {
    bg: 'bg-rose-50 border-rose-100 dark:bg-rose-950/60 dark:border-rose-800/60',
    fg: '#F43F5E',
  },
  lehenga: {
    bg: 'bg-amber-50 border-amber-100 dark:bg-amber-950/60 dark:border-amber-800/60',
    fg: '#F59E0B',
  },
  kurta: {
    bg: 'bg-orange-50 border-orange-100 dark:bg-orange-950/60 dark:border-orange-800/60',
    fg: '#F97316',
  },
  blanket: {
    bg: 'bg-purple-50 border-purple-100 dark:bg-purple-950/60 dark:border-purple-800/60',
    fg: '#A855F7',
  },
  curtain: {
    bg: 'bg-cyan-50 border-cyan-100 dark:bg-cyan-950/60 dark:border-cyan-800/60',
    fg: '#06B6D4',
  },
  shoes: {
    bg: 'bg-emerald-50 border-emerald-100 dark:bg-emerald-950/60 dark:border-emerald-800/60',
    fg: '#10B981',
  },
  default: {
    bg: 'bg-slate-100 border-slate-200 dark:bg-slate-800 dark:border-slate-700',
    fg: '#94A3B8',
  },
};

export const GarmentIcon: React.FC<{
  itemName: string;
  category?: string;
  size?: 'sm' | 'md';
}> = ({ itemName, category, size = 'md' }) => {
  const kind = detectGarmentKind(itemName, category);
  const style = KIND_STYLES[kind];
  const boxSize = size === 'sm' ? 'w-8 h-8 rounded-lg' : 'w-11 h-11 rounded-xl';
  const svgSize = size === 'sm' ? 'w-5 h-5' : 'w-6 h-6';

  return (
    <div
      className={`${boxSize} ${style.bg} border flex items-center justify-center shrink-0`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 32 32" fill="none" className={svgSize}>
        {kind === 'suit' && (
          <>
            <path
              d="M9 7L13 5L16 10L19 5L23 7L26 13L23 15V27H9V15L6 13L9 7Z"
              fill={style.fg}
              fillOpacity="0.16"
              stroke={style.fg}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path d="M13 5L16 16L19 5" stroke={style.fg} strokeWidth="1.8" strokeLinejoin="round" />
            <circle cx="16" cy="20" r="1" fill={style.fg} />
            <circle cx="16" cy="23.5" r="1" fill={style.fg} />
          </>
        )}

        {kind === 'shirt' && (
          <>
            <path
              d="M10 6L13 5C14 7 18 7 19 5L22 6L27 11L24 15L21 13V26H11V13L8 15L5 11L10 6Z"
              fill={style.fg}
              fillOpacity="0.16"
              stroke={style.fg}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path d="M16 8V25" stroke={style.fg} strokeWidth="1.6" strokeLinecap="round" />
          </>
        )}

        {kind === 'trousers' && (
          <>
            <path
              d="M10 5H22L24 27H18.5L16 14L13.5 27H8L10 5Z"
              fill={style.fg}
              fillOpacity="0.16"
              stroke={style.fg}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path d="M10 9H22" stroke={style.fg} strokeWidth="1.8" />
          </>
        )}

        {kind === 'saree' && (
          <>
            <path
              d="M8 6H22L25 26H7L8 6Z"
              fill={style.fg}
              fillOpacity="0.16"
              stroke={style.fg}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path d="M8 6L24 20" stroke={style.fg} strokeWidth="1.8" />
            <path d="M12 26V15M16 26V17M20 26V19" stroke={style.fg} strokeWidth="1.6" strokeLinecap="round" />
          </>
        )}

        {kind === 'lehenga' && (
          <>
            <path
              d="M12 5H20L19 10H13L12 5Z"
              fill={style.fg}
              fillOpacity="0.22"
              stroke={style.fg}
              strokeWidth="1.8"
            />
            <path
              d="M12 12H20L26 27H6L12 12Z"
              fill={style.fg}
              fillOpacity="0.16"
              stroke={style.fg}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path d="M8 23H24" stroke={style.fg} strokeWidth="1.6" strokeDasharray="2 2" />
          </>
        )}

        {kind === 'kurta' && (
          <>
            <path
              d="M10 6H22L26 12L23 15L21 13V27H11V13L9 15L6 12L10 6Z"
              fill={style.fg}
              fillOpacity="0.16"
              stroke={style.fg}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path d="M16 6V14" stroke={style.fg} strokeWidth="2" strokeLinecap="round" />
          </>
        )}

        {kind === 'blanket' && (
          <>
            <rect
              x="6"
              y="8"
              width="20"
              height="6"
              rx="3"
              fill={style.fg}
              fillOpacity="0.18"
              stroke={style.fg}
              strokeWidth="2"
            />
            <rect
              x="6"
              y="14"
              width="20"
              height="6"
              rx="3"
              fill={style.fg}
              fillOpacity="0.12"
              stroke={style.fg}
              strokeWidth="2"
            />
            <rect
              x="6"
              y="20"
              width="20"
              height="5"
              rx="2.5"
              fill={style.fg}
              fillOpacity="0.18"
              stroke={style.fg}
              strokeWidth="2"
            />
          </>
        )}

        {kind === 'curtain' && (
          <>
            <path d="M5 6H27" stroke={style.fg} strokeWidth="2.2" strokeLinecap="round" />
            <path
              d="M7 6H15V26C12 24 9 24 7 26V6Z"
              fill={style.fg}
              fillOpacity="0.16"
              stroke={style.fg}
              strokeWidth="1.9"
            />
            <path
              d="M17 6H25V26C23 24 20 24 17 26V6Z"
              fill={style.fg}
              fillOpacity="0.16"
              stroke={style.fg}
              strokeWidth="1.9"
            />
          </>
        )}

        {kind === 'shoes' && (
          <>
            <path
              d="M5 20C5 16 8 14 12 14L15 10L19 14C23 15 27 17 27 21V23H5V20Z"
              fill={style.fg}
              fillOpacity="0.18"
              stroke={style.fg}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path d="M5 23H27" stroke={style.fg} strokeWidth="2.2" strokeLinecap="round" />
          </>
        )}

        {kind === 'default' && (
          <>
            <path
              d="M16 8C14.8 8 14 8.8 14 10C14 11 14.7 11.6 16 12V14L6 21H26L16 14"
              stroke={style.fg}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path d="M9 21V26H23V21" stroke={style.fg} strokeWidth="2" strokeLinejoin="round" />
          </>
        )}
      </svg>
    </div>
  );
};

export const ServiceBadge: React.FC<{ serviceType: string }> = ({ serviceType }) => {
  const lower = serviceType.toLowerCase();

  let badgeClass =
    'bg-indigo-50 text-indigo-700 border-indigo-200/70 dark:bg-indigo-950/70 dark:text-indigo-300 dark:border-indigo-800/60';
  let icon = (
    <svg viewBox="0 0 16 16" fill="none" className="w-3 h-3 shrink-0">
      <path
        d="M8 2L9.5 6L13.5 7.5L9.5 9L8 13L6.5 9L2.5 7.5L6.5 6L8 2Z"
        fill="currentColor"
      />
    </svg>
  );

  if (lower.includes('press') || lower.includes('iron')) {
    badgeClass =
      'bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800/60';
    icon = (
      <svg viewBox="0 0 16 16" fill="none" className="w-3 h-3 shrink-0">
        <path
          d="M4 5H11L13.5 11.5H2.5C2.5 9 4.5 8 7.5 8H12"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  } else if (lower.includes('roll') || lower.includes('polish')) {
    badgeClass =
      'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200/80 dark:bg-fuchsia-950/70 dark:text-fuchsia-300 dark:border-fuchsia-800/60';
    icon = (
      <svg viewBox="0 0 16 16" fill="none" className="w-3 h-3 shrink-0">
        <circle cx="8" cy="8" r="5" stroke="currentColor" strokeWidth="1.6" />
        <circle cx="8" cy="8" r="2" fill="currentColor" />
      </svg>
    );
  } else if (lower.includes('shoe')) {
    badgeClass =
      'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800/60';
    icon = (
      <svg viewBox="0 0 16 16" fill="none" className="w-3 h-3 shrink-0">
        <path
          d="M2.5 11H13.5V9.5C13.5 8 11.5 7 9.5 6.5L7.5 4.5L5.5 6.5C3.5 6.5 2.5 8 2.5 9.5V11Z"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </svg>
    );
  } else if (lower.includes('wash') || lower.includes('laundry')) {
    badgeClass =
      'bg-sky-50 text-sky-700 border-sky-200/80 dark:bg-sky-950/70 dark:text-sky-300 dark:border-sky-800/60';
    icon = (
      <svg viewBox="0 0 16 16" fill="none" className="w-3 h-3 shrink-0">
        <path
          d="M8 2.5C8 2.5 4 7 4 9.8C4 12 5.8 13.5 8 13.5C10.2 13.5 12 12 12 9.8C12 7 8 2.5 8 2.5Z"
          stroke="currentColor"
          strokeWidth="1.6"
        />
      </svg>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] sm:text-[11px] font-semibold truncate ${badgeClass}`}
    >
      {icon}
      <span className="truncate">{serviceType}</span>
    </span>
  );
};
