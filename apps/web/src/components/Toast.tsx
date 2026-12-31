import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, AlertCircle, AlertTriangle, X, XCircle } from 'lucide-react';

export type ToastVariant = 'success' | 'error';

export interface ToastItem {
  id: string;
  variant: ToastVariant;
  title: string;
  message?: string;
}

export interface ConfirmDialogOptions {
  title: string;
  message: string;
  metaLabel?: string;
  metaValue?: string;
  confirmText?: string;
  cancelText?: string;
  destructive?: boolean;
}

interface PendingConfirmRequest {
  id: string;
  options: ConfirmDialogOptions;
  resolve: (confirmed: boolean) => void;
}

type ToastListener = (item: ToastItem) => void;
type ConfirmListener = (req: PendingConfirmRequest) => void;

const toastListeners = new Set<ToastListener>();
const confirmListeners = new Set<ConfirmListener>();

function emitToast(variant: ToastVariant, title: string, message?: string) {
  const item: ToastItem = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    variant,
    title,
    message,
  };
  toastListeners.forEach((fn) => fn(item));
}

export const toast = {
  success: (title: string, message?: string) => emitToast('success', title, message),
  error: (title: string, message?: string) => emitToast('error', title, message),
};

export function confirmDialog(options: ConfirmDialogOptions): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    const req: PendingConfirmRequest = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      options,
      resolve,
    };
    if (confirmListeners.size === 0) {
      resolve(false);
      return;
    }
    confirmListeners.forEach((fn) => fn(req));
  });
}

export const ToastContainer: React.FC = () => {
  const [items, setItems] = useState<ToastItem[]>([]);
  const [confirmReq, setConfirmReq] = useState<PendingConfirmRequest | null>(null);
  const dismissTimersRef = useRef<Map<string, number>>(new Map());
  const pendingConfirmRef = useRef<PendingConfirmRequest | null>(null);
  pendingConfirmRef.current = confirmReq;

  const dismissToast = (id: string) => {
    const timerId = dismissTimersRef.current.get(id);
    if (timerId !== undefined) {
      window.clearTimeout(timerId);
      dismissTimersRef.current.delete(id);
    }
    setItems((prev) => prev.filter((t) => t.id !== id));
  };

  useEffect(() => {
    const timers = dismissTimersRef.current;

    const onToast: ToastListener = (item) => {
      setItems((prev) => {
        const next = [...prev.slice(-3), item];
        // Clear timers for any evicted toasts beyond max visible slice
        const keptIds = new Set(next.map((t) => t.id));
        for (const [tid, handle] of timers.entries()) {
          if (!keptIds.has(tid)) {
            window.clearTimeout(handle);
            timers.delete(tid);
          }
        }
        return next;
      });
      const timerId = window.setTimeout(() => {
        timers.delete(item.id);
        setItems((prev) => prev.filter((t) => t.id !== item.id));
      }, 4500);
      timers.set(item.id, timerId);
    };

    const onConfirm: ConfirmListener = (req) => {
      if (pendingConfirmRef.current) {
        pendingConfirmRef.current.resolve(false);
      }
      setConfirmReq(req);
    };

    toastListeners.add(onToast);
    confirmListeners.add(onConfirm);

    return () => {
      toastListeners.delete(onToast);
      confirmListeners.delete(onConfirm);
      for (const handle of timers.values()) {
        window.clearTimeout(handle);
      }
      timers.clear();
      if (pendingConfirmRef.current) {
        pendingConfirmRef.current.resolve(false);
        pendingConfirmRef.current = null;
      }
    };
  }, []);

  const settleConfirm = (confirmed: boolean) => {
    if (!confirmReq) return;
    const { resolve } = confirmReq;
    setConfirmReq(null);
    resolve(confirmed);
  };

  return (
    <>
      {items.length > 0 && (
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
                  onClick={() => dismissToast(item.id)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  aria-label="Dismiss notification"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {confirmReq && (
        <div className="fixed inset-0 z-[110] bg-slate-900/50 backdrop-blur-2xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-5">
            <div className="flex items-start gap-3.5">
              <div
                className={`w-10 h-10 rounded-2xl border flex items-center justify-center shrink-0 ${
                  confirmReq.options.destructive !== false
                    ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400'
                    : 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-400'
                }`}
              >
                <AlertTriangle className="w-5 h-5" />
              </div>

              <div className="min-w-0 flex-1">
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  {confirmReq.options.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  {confirmReq.options.message}
                </p>
              </div>

              <button
                type="button"
                onClick={() => settleConfirm(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close confirmation"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {confirmReq.options.metaLabel && confirmReq.options.metaValue && (
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-800/60 px-4 py-3 flex items-center justify-between text-xs tabular-nums">
                <span className="font-semibold text-slate-600 dark:text-slate-300">
                  {confirmReq.options.metaLabel}
                </span>
                <span className="font-extrabold text-slate-900 dark:text-white">
                  {confirmReq.options.metaValue}
                </span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => settleConfirm(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200"
              >
                {confirmReq.options.cancelText || 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => settleConfirm(true)}
                className={`px-4 py-2 rounded-xl text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs ${
                  confirmReq.options.destructive !== false
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-[#4F46E5] hover:bg-indigo-700'
                }`}
              >
                {confirmReq.options.destructive !== false && (
                  <XCircle className="w-3.5 h-3.5" />
                )}
                <span>{confirmReq.options.confirmText || 'Confirm'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};