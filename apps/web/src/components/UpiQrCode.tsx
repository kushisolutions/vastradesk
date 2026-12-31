import React, { useEffect, useRef, useState } from 'react';
import { QrCode, Copy, Check, ExternalLink, AlertCircle } from 'lucide-react';

interface UpiQrCodeProps {
  upiId?: string;
  payeeName: string;
  amount?: number;
  orderNumber: string;
  compact?: boolean;
  /**
   * Show the "Pay via UPI App" (`upi://pay`) deep-link button.
   * Defaults to false because store counter POS, rider handoff, and settings previews
   * are shown to the customer to scan — not tapped on the same device.
   * When enabled (customer's own receipt page), renders on mobile viewports only (`sm:hidden`)
   * since desktop browsers cannot launch mobile UPI apps.
   */
  showPayAppButton?: boolean;
  showCopyButton?: boolean;
  label?: string;
}

export const UpiQrCode: React.FC<UpiQrCodeProps> = ({
  upiId,
  payeeName,
  amount,
  orderNumber,
  compact = false,
  showPayAppButton = false,
  showCopyButton = true,
  label = 'Scan & Pay via UPI',
}) => {
  const [copied, setCopied] = useState(false);
  const [imgError, setImgError] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const cleanUpi = (upiId || '').trim();
  const numericAmount = amount === undefined || amount === null ? 0 : Number(amount);
  const hasAmount = Number.isFinite(numericAmount) && numericAmount > 0;
  const formattedAmount = hasAmount ? numericAmount.toFixed(2) : '';

  useEffect(() => {
    setImgError(false);
  }, [cleanUpi, formattedAmount, payeeName, orderNumber]);

  if (!cleanUpi) {
    return (
      <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/80 dark:bg-amber-950/30 p-3.5 text-left">
        <div className="flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div>
            <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
              {hasAmount
                ? `Pay ₹${Math.round(numericAmount).toLocaleString('en-IN')} via Cash or Store UPI`
                : 'Pay via Cash or Store UPI'}
            </p>
            <p className="text-[11px] text-amber-700 dark:text-amber-300/80 mt-0.5">
              Store UPI ID is not configured yet. Add the store UPI ID in Profile Settings to show a scannable QR code here.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const upiUri = `upi://pay?pa=${encodeURIComponent(cleanUpi)}&pn=${encodeURIComponent(
    payeeName || 'VastraDesk Store',
  )}${hasAmount ? `&am=${formattedAmount}` : ''}&cu=INR&tn=${encodeURIComponent(`Order ${orderNumber}`)}`;

  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=8&data=${encodeURIComponent(
    upiUri,
  )}`;

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(cleanUpi);
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopied(false);
        copyTimerRef.current = null;
      }, 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className={`rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 ${
        compact ? 'p-3.5' : 'p-4'
      } text-center`}
    >
      <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 mb-2.5">
        <QrCode className="w-3.5 h-3.5" />
        <span>{label}</span>
      </div>

      <div
        className={`mx-auto ${
          compact ? 'w-36 h-36 p-2' : 'w-40 h-40 p-2'
        } rounded-xl bg-white shadow-2xs border border-slate-200/80 flex items-center justify-center`}
      >
        {!imgError ? (
          <img
            src={qrImageUrl}
            alt={`UPI QR for ${orderNumber}`}
            className="w-full h-full object-contain rounded-md"
            onError={() => setImgError(true)}
          />
        ) : (
          <div className="text-[11px] text-slate-500 px-2">
            Use the UPI ID below to complete payment
          </div>
        )}
      </div>

      <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 mt-2 tabular-nums">
        {payeeName}
        {hasAmount ? ` · ₹${Math.round(numericAmount).toLocaleString('en-IN')}` : ''}
      </p>
      <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
        GPay · PhonePe · Paytm · BHIM
      </p>

      {/* Print-only plain UPI ID */}
      <p className="hidden print:block text-[11px] font-mono text-slate-600 mt-1">
        UPI ID: {cleanUpi}
      </p>

      {(showPayAppButton || showCopyButton) ? (
        <div className="mt-2.5 flex flex-col sm:flex-row items-center justify-center gap-2 print:hidden">
          {showPayAppButton && (
            <a
              href={upiUri}
              className="sm:hidden w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-bold shadow-xs transition"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>
                {hasAmount
                  ? `Pay ₹${Math.round(numericAmount).toLocaleString('en-IN')} via UPI App`
                  : 'Pay via UPI App'}
              </span>
            </a>
          )}
          {showCopyButton && (
            <button
              type="button"
              onClick={handleCopyUpi}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 text-xs font-medium transition"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Copied UPI ID</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-slate-400" />
                  <span>{cleanUpi}</span>
                </>
              )}
            </button>
          )}
        </div>
      ) : (
        <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-1.5 print:hidden">
          {cleanUpi}
        </p>
      )}
    </div>
  );
};
