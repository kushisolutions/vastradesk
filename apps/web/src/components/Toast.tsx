import React, { useEffect, useState } from 'react';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';

export type ToastVariant = 'success' | 'error';

export interface ToastItem {
  id: string;
  variant: ToastVariant;
  title: string;
  message?: string;
}

type ToastListener = (item: ToastItem) => void;
const listeners = new Set<ToastListener>();

function emitToast(variant: ToastVariant, title: string, message?: string) {
  const item: ToastItem = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    variant,
    title,
    message,
  };
  listeners.forEach((fn) => fn(item));
}

export const toast = {
  success: (title: string, message?: string) => emitToast('success', title, message),
  error: (title: string, message?: string) => emitToast('error', title, message),
};

export const ToastContainer: React.FC = () => {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => {
    const onToast: ToastListener = (item) => {
      setItems((prev) => [...prev.slice(-3), item]);
      setTimeout(() => {
        setItems((prev) => prev.filter((t) => t.id !== item.id));
      }, 4500);
    };
    listeners.add(onToast);
    return () => {
      listeners.delete(onToast);
    };
  }, []);

  if (items.length === 0) return null;

  return (
    <div className="fixed top-4 right-4 z-[100] flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0">
      {items.map((item) => {
        const isSuccess = item.variant === 'success';
        return (
          <div
            key={item.id}
            role="status"
            className={`pointer-events-auto rounded-2xl border p-4 shadow-xl backdrop-blur bg-white/95 dark:bg-slate-900/95 flex items-start gap-3 transition-all ${
              isSuccess
                ? 'border-emerald-200 dark:border-emerald-800'
                : 'border-rose-200 dark:border-rose-800'
            }`}
          >
            {isSuccess ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            )}

            <div className="flex-1 min-w-0">
              <p
                className={`text-xs font-extrabold ${
                  isSuccess
                    ? 'text-emerald-950 dark:text-emerald-200'
                    : 'text-rose-950 dark:text-rose-200'
                }`}
              >
                {item.title}
              </p>
              {item.message && (
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                  {item.message}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => setItems((prev) => prev.filter((t) => t.id !== item.id))}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              aria-label="Dismiss notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};