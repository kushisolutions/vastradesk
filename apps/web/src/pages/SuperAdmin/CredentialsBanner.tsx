import React, { useState } from 'react';
import { Copy, Check, X } from 'lucide-react';
import { toast } from '../../components/Toast';
import type { SharedCredentials } from './types';

interface CredentialsBannerProps {
  sharedCred: SharedCredentials;
  onDismiss: () => void;
}

export const CredentialsBanner: React.FC<CredentialsBannerProps> = ({
  sharedCred,
  onDismiss,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const lines = [
      `VastraDesk Store Owner Login (${sharedCred.title})`,
      sharedCred.username ? `Username: ${sharedCred.username}` : null,
      `Mobile: ${sharedCred.phone}`,
      `Default Password: ${sharedCred.password}`,
      sharedCred.activationCode ? `8-Char Activation Code: ${sharedCred.activationCode}` : null,
      'Portal: https://vastradesk.co.in',
    ]
      .filter(Boolean)
      .join('\n');
    await navigator.clipboard.writeText(lines).catch(() => {});
    setCopied(true);
    toast.success('Credentials Copied', 'Ready to share with the store owner.');
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs font-extrabold text-emerald-900 dark:text-emerald-200">
            Store Credentials Ready · {sharedCred.title}
          </p>
          {sharedCred.activationCode && (
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                sharedCred.deliveryMode === 'SENT'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-amber-100 text-amber-800 border border-amber-200'
              }`}
            >
              {sharedCred.deliveryMode === 'SENT'
                ? 'Code sent on WhatsApp'
                : 'Share code manually'}
            </span>
          )}
        </div>
        <p className="text-xs text-emerald-800 dark:text-emerald-300 tabular-nums flex flex-wrap items-center gap-x-2 gap-y-1">
          {sharedCred.username && (
            <span>
              Username: <strong>{sharedCred.username}</strong> ·
            </span>
          )}
          <span>
            Mobile: <strong>{sharedCred.phone}</strong> ·
          </span>
          <span>
            Password: <strong>{sharedCred.password}</strong>
          </span>
          {sharedCred.activationCode && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-emerald-300 font-extrabold">
              8-Char Code: <strong className="tracking-wider">{sharedCred.activationCode}</strong>
            </span>
          )}
        </p>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
        >
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss credentials banner"
          className="p-2 rounded-xl text-emerald-700 hover:bg-emerald-100"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
