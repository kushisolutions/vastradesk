import React, { useState } from 'react';
import { QrCode, Copy, Check, ExternalLink, AlertCircle } from 'lucide-react';

interface UpiQrCodeProps {
  upiId?: string;
  payeeName: string;
  amount?: number;
  orderNumber: string;
  compact?: boolean;
  showPayAppButton?: boolean;
}

export const UpiQrCode: React.FC<UpiQrCodeProps> = ({
  upiId,
  payeeName,
  amount,
  orderNumber,
  compact = false,
  showPayAppButton = true,
}) => {
  const [copied, setCopied] = useState(false);
  const [imgError, setImgError] = useState(false);

  const cleanUpi = (upiId || '').trim();
  const numericAmount = amount === undefined || amount === null ? 0 : Number(amount);
  const hasAmount = Number.isFinite(numericAmount) && numericAmount > 0;
  const formattedAmount = hasAmount ? numericAmount.toFixed(2) : '';

  if (!cleanUpi) {
    return (
      <div className="rounded-2xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/80 dark:bg-amber-950/30 p-4 text-left">
        <div className="flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
              {hasAmount
                ? `Pay ₹${numericAmount.toLocaleString('en-IN')} via Cash or Store UPI`
                : 'Pay via Cash or Store UPI'}
            </p>
            <p className="text-xs text-amber-700 dark:text-amber-300/80 mt-0.5">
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
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className={`rounded-2xl border border-indigo-100 dark:border-indigo-900/60 bg-gradient-to-b from-indigo-50/70 to-white dark:from-indigo-950/40 dark:to-slate-900 ${
        compact ? 'p-4' : 'p-5'
      } text-center`}
    >
      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-100/80 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 text-xs font-semibold mb-3">
        <QrCode className="w-3.5 h-3.5" />
        Scan &amp; Pay via UPI
      </div>

      <div className="mx-auto w-44 h-44 rounded-2xl bg-white p-2.5 shadow-sm border border-slate-200/80 flex items-center justify-center">
        {!imgError ? (
          <img
            src={qrImageUrl}
            alt={`UPI QR for ${orderNumber}`}
            className="w-full h-full object-contain rounded-lg"
            onError={() => setImgError(true)}
          />
        ) : (
          <div className="text-xs text-slate-500 px-2">
            Use the button or UPI ID below to complete payment
          </div>
        )}
      </div>

      <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 mt-2.5">
        {payeeName}
        {hasAmount ? ` · ₹${Math.round(numericAmount).toLocaleString('en-IN')}` : ''}
      </p>
      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
        GPay · PhonePe · Paytm · BHIM
      </p>

      <div className="mt-3 flex flex-col sm:flex-row items-center justify-center gap-2">
        {showPayAppButton && (
          <a
            href={upiUri}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-bold shadow-xs transition"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>
              {hasAmount
                ? `Pay ₹${Math.round(numericAmount).toLocaleString('en-IN')} via UPI App`
                : 'Pay via UPI App'}
            </span>
          </a>
        )}
        <button
          type="button"
          onClick={handleCopyUpi}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 text-xs font-medium transition"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-600" />
              Copied UPI ID
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5 text-slate-400" />
              {cleanUpi}
            </>
          )}
        </button>
      </div>
    </div>
  );
};