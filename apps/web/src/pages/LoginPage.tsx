import React, { useState } from 'react';
import {
  Loader2,
  ArrowLeft,
  KeyRound,
  CheckCircle2,
  Phone,
  ShieldCheck,
  X,
  Eye,
  EyeOff,
  Send,
  LockKeyhole,
} from 'lucide-react';
import { apiFetch } from '../lib/apiClient';
import { VastraDeskWordmark } from '../components/VastraDeskWordmark';

interface LoginPageProps {
  onLoginSuccess: (payload: { user: any; tenant: any }) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLoginSuccess }) => {
  const [mode, setMode] = useState<'login' | 'activate' | 'forgot'>('login');

  // Pure in-memory login state (no localStorage or sessionStorage)
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Forced first-login activation (8-char WhatsApp code + new password)
  const [activationToken, setActivationToken] = useState<string | null>(null);
  const [activationIdentifier, setActivationIdentifier] = useState('');
  const [activationCode, setActivationCode] = useState('');
  const [activationNewPassword, setActivationNewPassword] = useState('');
  const [activationConfirmPassword, setActivationConfirmPassword] = useState('');
  const [activating, setActivating] = useState(false);
  const [resendingCode, setResendingCode] = useState(false);
  const [activationNotice, setActivationNotice] = useState<string | null>(null);
  const [activationError, setActivationError] = useState<string | null>(null);

  // Forgot username/password state
  const [lookupInput, setLookupInput] = useState('');
  const [lookingUp, setLookingUp] = useState(false);
  const [foundAccounts, setFoundAccounts] = useState<any[]>([]);
  const [selectedAccount, setSelectedAccount] = useState<any | null>(null);
  const [verificationCode, setVerificationCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetDoneMsg, setResetDoneMsg] = useState<string | null>(null);
  const [forgotError, setForgotError] = useState<string | null>(null);

  const submitLogin = async () => {
    const cleanId = identifier.trim();
    const cleanPwd = password.trim();
    if (!cleanId || !cleanPwd) {
      setError('Please enter your username or mobile number and password.');
      return;
    }

    setLoading(true);
    setError(null);
    setActivationError(null);
    setActivationNotice(null);

    try {
      const data = await apiFetch('/api/v1/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          username: cleanId,
          phone: cleanId,
          password: cleanPwd,
        }),
      });

      if (data?.requiresPasswordChange) {
        setActivationToken(data.activationToken || null);
        setActivationIdentifier(data.username || data.phone || cleanId);
        setActivationCode('');
        setActivationNewPassword('');
        setActivationConfirmPassword('');
        setActivationNotice(
          'For security, you must change your default password using the 8-character alphanumeric code sent to your WhatsApp.',
        );
        setMode('activate');
        return;
      }

      onLoginSuccess(data);
    } catch (err: any) {
      setError(err?.message || 'Unable to sign in. Check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleActivateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = activationCode.trim().toUpperCase();
    const cleanNewPwd = activationNewPassword.trim();
    const cleanConfirmPwd = activationConfirmPassword.trim();

    if (cleanCode.length !== 8) {
      setActivationError('Please enter the 8-character alphanumeric code sent on WhatsApp.');
      return;
    }
    if (cleanNewPwd.length < 6) {
      setActivationError('New password must be at least 6 characters.');
      return;
    }
    if (cleanNewPwd !== cleanConfirmPwd) {
      setActivationError('New password and confirm password do not match.');
      return;
    }

    setActivating(true);
    setActivationError(null);
    try {
      const data = await apiFetch('/api/v1/auth/activate-account', {
        method: 'POST',
        body: JSON.stringify({
          activationToken: activationToken || undefined,
          username: activationIdentifier,
          phone: activationIdentifier,
          activationCode: cleanCode,
          newPassword: cleanNewPwd,
        }),
      });
      onLoginSuccess(data);
    } catch (err: any) {
      setActivationError(
        err?.message || 'Could not verify the 8-character code or update password.',
      );
    } finally {
      setActivating(false);
    }
  };

  const handleResendActivationCode = async () => {
    setResendingCode(true);
    setActivationError(null);
    setActivationNotice(null);
    try {
      await apiFetch('/api/v1/auth/request-activation-resend', {
        method: 'POST',
        body: JSON.stringify({
          activationToken: activationToken || undefined,
          username: activationIdentifier,
          phone: activationIdentifier,
        }),
      });
      setActivationNotice(
        'A fresh 8-character alphanumeric code has been sent to your WhatsApp number.',
      );
    } catch (err: any) {
      setActivationError(
        err?.message || 'Unable to resend WhatsApp code right now. Ask Super Admin to resend.',
      );
    } finally {
      setResendingCode(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !loading) {
      e.preventDefault();
      submitLogin();
    }
  };

  const handleLookupAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanLookup = lookupInput.trim();
    if (!cleanLookup) return;
    setLookingUp(true);
    setForgotError(null);
    setFoundAccounts([]);
    setSelectedAccount(null);
    setVerificationCode('');
    setNewPassword('');
    setShowResetPassword(false);
    setResetDoneMsg(null);
    try {
      const res = await apiFetch('/api/v1/auth/forgot-lookup', {
        method: 'POST',
        body: JSON.stringify({ identifier: cleanLookup }),
      });
      const list = res?.accounts || [];
      setFoundAccounts(list);
      if (list.length === 1) {
        setSelectedAccount(list[0]);
      }
    } catch (err: any) {
      setForgotError(err?.message || 'No matching account found.');
    } finally {
      setLookingUp(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAccount) return;
    const cleanCode = verificationCode.trim();
    setResetting(true);
    setForgotError(null);
    try {
      const res = await apiFetch('/api/v1/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          userId: selectedAccount.userId,
          verificationCode: cleanCode,
          newPassword,
        }),
      });
      setResetDoneMsg(res.message || 'Password updated. You can now sign in.');
      setIdentifier(selectedAccount.phone);
      setPassword('');
      setVerificationCode('');
      setNewPassword('');
      setShowResetPassword(false);
    } catch (err: any) {
      setForgotError(
        err?.message || 'Verification failed. Please check your Store Code or Recovery Key.',
      );
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-indigo-50/40 to-slate-100 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl shadow-xl p-7 sm:p-8">
        <div className="flex items-center gap-3 mb-6">
          <img
            src="/favicon.svg"
            alt="Vastra Desk"
            className="w-11 h-11 rounded-2xl object-contain shrink-0 border border-slate-200/80 dark:border-slate-800 bg-white p-1"
          />
          <div>
            <h1 className="text-xl tracking-tight">
              <VastraDeskWordmark />
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Garment Billing, Rack Tracking &amp; WhatsApp Receipts
            </p>
          </div>
        </div>

        {mode === 'login' && (
          <div onKeyDown={handleKeyDown} className="space-y-4">
            {error && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-medium">
                {error}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Username or Mobile Number
              </label>
              <div className="relative">
                <input
                  type="text"
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  data-lpignore="true"
                  data-form-type="other"
                  placeholder="Enter username or mobile number"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  className="w-full pl-4 pr-9 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                {identifier && (
                  <button
                    type="button"
                    onClick={() => {
                      setIdentifier('');
                      setPassword('');
                    }}
                    title="Clear input"
                    className="p-1 text-slate-400 hover:text-slate-600 absolute right-2.5 top-1/2 -translate-y-1/2"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  data-lpignore="true"
                  data-form-type="other"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-4 pr-10 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  title={showPassword ? 'Hide password' : 'Show password'}
                  className="p-1 text-slate-400 hover:text-slate-600 absolute right-2.5 top-1/2 -translate-y-1/2"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={submitLogin}
              disabled={loading}
              className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm inline-flex items-center justify-center gap-2 transition disabled:opacity-60"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              {loading ? 'Signing in...' : 'Sign In'}
            </button>

            <div className="pt-1 text-center">
              <button
                type="button"
                onClick={() => {
                  setMode('forgot');
                  setForgotError(null);
                  setResetDoneMsg(null);
                  setVerificationCode('');
                  setNewPassword('');
                  setShowResetPassword(false);
                }}
                className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                Forgot username or password?
              </button>
            </div>
          </div>
        )}

        {mode === 'activate' && (
          <form onSubmit={handleActivateAccount} className="space-y-4">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setPassword('');
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-white"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Sign In
            </button>

            <div className="flex items-start gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 flex items-center justify-center shrink-0 mt-0.5">
                <LockKeyhole className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Set New Password &amp; Verify Code
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Account: <strong className="text-slate-800 dark:text-slate-200">{activationIdentifier}</strong>
                </p>
              </div>
            </div>

            {activationNotice && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs font-medium">
                {activationNotice}
              </div>
            )}

            {activationError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-medium">
                {activationError}
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  8-Character WhatsApp Code
                </label>
                <button
                  type="button"
                  disabled={resendingCode}
                  onClick={handleResendActivationCode}
                  className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1 disabled:opacity-50"
                >
                  {resendingCode ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Send className="w-3 h-3" />
                  )}
                  <span>{resendingCode ? 'Sending...' : 'Missed code? Resend'}</span>
                </button>
              </div>
              <input
                type="text"
                required
                maxLength={8}
                autoComplete="off"
                data-lpignore="true"
                placeholder="e.g. A7K9M2P4"
                value={activationCode}
                onChange={(e) =>
                  setActivationCode(e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 8))
                }
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800 text-sm font-extrabold tracking-[0.2em] uppercase tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                New Password (min 6 characters)
              </label>
              <input
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                data-lpignore="true"
                placeholder="Choose a strong new password"
                value={activationNewPassword}
                onChange={(e) => setActivationNewPassword(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Confirm New Password
              </label>
              <input
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                data-lpignore="true"
                placeholder="Re-enter your new password"
                value={activationConfirmPassword}
                onChange={(e) => setActivationConfirmPassword(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <button
              type="submit"
              disabled={activating}
              className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm inline-flex items-center justify-center gap-2 transition disabled:opacity-60"
            >
              {activating && <Loader2 className="w-4 h-4 animate-spin" />}
              {activating ? 'Verifying & Updating...' : 'Verify Code & Set Password'}
            </button>
          </form>
        )}

        {mode === 'forgot' && (
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setVerificationCode('');
                setNewPassword('');
                setShowResetPassword(false);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-white"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Sign In
            </button>

            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                Recover Account or Reset Password
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Look up your login mobile number using your name or phone, then reset your password.
              </p>
            </div>

            {forgotError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 text-rose-700 text-xs font-medium">
                {forgotError}
              </div>
            )}

            {resetDoneMsg && (
              <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 text-emerald-700 text-xs font-medium space-y-2">
                <div className="flex items-center gap-2 font-semibold">
                  <CheckCircle2 className="w-4 h-4" />
                  {resetDoneMsg}
                </div>
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                >
                  Continue to Sign In
                </button>
              </div>
            )}

            <form onSubmit={handleLookupAccount} autoComplete="off" className="space-y-3">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Registered Mobile Number or Full Name
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  data-lpignore="true"
                  data-form-type="other"
                  placeholder="Enter mobile number or full name"
                  value={lookupInput}
                  onChange={(e) => setLookupInput(e.target.value)}
                  className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800 text-sm"
                />
                <button
                  type="submit"
                  disabled={lookingUp}
                  className="px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
                >
                  {lookingUp && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {lookingUp ? 'Finding...' : 'Find'}
                </button>
              </div>
            </form>

            {foundAccounts.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Matching Account{foundAccounts.length > 1 ? 's' : ''}
                </p>
                {foundAccounts.map((acc) => (
                  <button
                    key={acc.userId}
                    type="button"
                    onClick={() => {
                      setSelectedAccount(acc);
                      setVerificationCode('');
                      setNewPassword('');
                      setShowResetPassword(false);
                    }}
                    className={`w-full text-left p-3 rounded-xl border transition ${
                      selectedAccount?.userId === acc.userId
                        ? 'border-indigo-600 bg-indigo-50/60 dark:bg-indigo-950/40'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {acc.name}{' '}
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-200/70 dark:bg-slate-800">
                        {acc.role}
                      </span>
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 flex items-center gap-1.5 tabular-nums">
                      <Phone className="w-3 h-3 text-indigo-600" />
                      Login ID: <strong>{acc.phone}</strong> · {acc.storeName}
                    </p>
                  </button>
                ))}
              </div>
            )}

            {selectedAccount && !resetDoneMsg && (
              <>
                {selectedAccount.role === 'STAFF' ? (
                  <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs space-y-1.5">
                    <p className="font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4" />
                      Staff Password Reset
                    </p>
                    <p className="text-amber-800 dark:text-amber-300 tabular-nums">
                      For store security, counter staff passwords are reset by your Store Owner
                      {selectedAccount.ownerContact
                        ? ` (${selectedAccount.ownerContact.name} · ${selectedAccount.ownerContact.phone})`
                        : ''}{' '}
                      from their <strong>Profile → Staff Management</strong> menu.
                    </p>
                  </div>
                ) : (
                  <form
                    key={selectedAccount.userId}
                    onSubmit={handleResetPassword}
                    autoComplete="off"
                    className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3"
                  >
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        {selectedAccount.role === 'SUPER_ADMIN'
                          ? 'Super Admin Recovery Key'
                          : 'Your Store Code (for verification)'}
                      </label>
                      <input
                        type="text"
                        required
                        name="recovery-verification-code"
                        autoComplete="off"
                        autoCorrect="off"
                        spellCheck={false}
                        data-lpignore="true"
                        data-form-type="other"
                        placeholder={
                          selectedAccount.role === 'SUPER_ADMIN'
                            ? 'Enter Admin Recovery Key'
                            : 'e.g. ST01'
                        }
                        value={verificationCode}
                        onChange={(e) => setVerificationCode(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        New Password (min 6 characters)
                      </label>
                      <div className="relative">
                        <input
                          type={showResetPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          name="recovery-new-password"
                          autoComplete="new-password"
                          data-lpignore="true"
                          data-form-type="other"
                          placeholder="Create a strong new password"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => setShowResetPassword((s) => !s)}
                          title={showResetPassword ? 'Hide password' : 'Show password'}
                          className="p-1 text-slate-400 hover:text-slate-600 absolute right-2.5 top-1/2 -translate-y-1/2"
                        >
                          {showResetPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={resetting}
                      className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
                    >
                      {resetting ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <KeyRound className="w-4 h-4" />
                      )}
                      {resetting ? 'Resetting Password...' : 'Reset Password'}
                    </button>
                  </form>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};