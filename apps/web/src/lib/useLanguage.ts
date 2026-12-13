import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';

export type AppLanguage = 'en' | 'te';

const STORAGE_KEY = 'vastradesk_lang';

interface LanguageContextValue {
  lang: AppLanguage;
  setLang: (lang: AppLanguage) => void;
  toggleLang: () => void;
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: 'en',
  setLang: () => {},
  toggleLang: () => {},
});

function readStoredLang(): AppLanguage {
  if (typeof window === 'undefined') return 'en';
  try {
    const val = window.localStorage.getItem(STORAGE_KEY);
    return val === 'te' ? 'te' : 'en';
  } catch {
    return 'en';
  }
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<AppLanguage>(readStoredLang);

  const setLang = useCallback((next: AppLanguage) => {
    setLangState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
    window.dispatchEvent(new CustomEvent('vastradesk-lang-change', { detail: next }));
  }, []);

  const toggleLang = useCallback(() => {
    setLangState((prev) => {
      const next: AppLanguage = prev === 'en' ? 'te' : 'en';
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // ignore
      }
      window.dispatchEvent(new CustomEvent('vastradesk-lang-change', { detail: next }));
      return next;
    });
  }, []);

  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<AppLanguage>).detail;
      if (detail === 'en' || detail === 'te') {
        setLangState(detail);
      }
    };
    window.addEventListener('vastradesk-lang-change', handler);
    return () => window.removeEventListener('vastradesk-lang-change', handler);
  }, []);

  return React.createElement(
    LanguageContext.Provider,
    { value: { lang, setLang, toggleLang } },
    children,
  );
}

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}

export function pickLabel(
  enText?: string | null,
  teText?: string | null,
  lang: AppLanguage = 'en',
): string {
  const en = (enText || '').trim();
  const te = (teText || '').trim();
  if (lang === 'te' && te) return te;
  return en || te || '';
}

export function LanguageSwitch({
  lang,
  onChange,
  compact = false,
}: {
  lang: AppLanguage;
  onChange: (next: AppLanguage) => void;
  compact?: boolean;
}) {
  return React.createElement(
    'div',
    {
      className:
        'inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5 shadow-sm',
      role: 'group',
      'aria-label': 'Language switch',
    },
    React.createElement(
      'button',
      {
        type: 'button',
        onClick: () => onChange('en'),
        className: `${compact ? 'px-1.5 sm:px-2 py-1 text-[10px] sm:text-[11px]' : 'px-2.5 py-1 text-xs'} font-bold rounded-md transition-colors whitespace-nowrap ${
          lang === 'en'
            ? 'bg-slate-900 text-white shadow-sm'
            : 'text-slate-600 hover:text-slate-900'
        }`,
      },
      'English',
    ),
    React.createElement(
      'button',
      {
        type: 'button',
        onClick: () => onChange('te'),
        className: `${compact ? 'px-1.5 sm:px-2 py-1 text-[10px] sm:text-[11px]' : 'px-2.5 py-1 text-xs'} font-bold rounded-md transition-colors whitespace-nowrap ${
          lang === 'te'
            ? 'bg-emerald-700 text-white shadow-sm'
            : 'text-slate-600 hover:text-slate-900'
        }`,
      },
      'తెలుగు',
    ),
  );
}
