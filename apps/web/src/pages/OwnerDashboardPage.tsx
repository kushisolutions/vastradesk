import React, { useState } from 'react';
import {
  IndianRupee,
  Wallet,
  Clock,
  Users,
  UserPlus,
  Settings,
  AlertTriangle,
  KeyRound,
  ShoppingBag,
} from 'lucide-react';
import { StoreReport, StaffMember, ReportRange } from '../types';

interface OwnerDashboardPageProps {
  report: StoreReport | null;
  reportRange: ReportRange;
  customFrom: string;
  customTo: string;
  onChangeReportFilter: (range: ReportRange, from?: string, to?: string) => void;
  staff: StaffMember[];
  storeName: string;
  upiVpa: string;
  onAddStaff: (name: string, phone: string, password: string) => Promise<void>;
  onToggleStaff: (id: string, isActive: boolean) => Promise<void>;
  onSaveSettings: (name: string, upiVpa: string) => Promise<void>;
  onChangePassword: (currentPassword: string, newPassword: string) => Promise<void>;
}

const RANGES: { id: ReportRange; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: 'weekly', label: 'This Week' },
  { id: 'monthly', label: 'This Month' },
  { id: 'quarterly', label: '3 Months' },
  { id: 'yearly', label: 'This Year' },
  { id: 'custom', label: 'Custom Dates' },
];

export const OwnerDashboardPage: React.FC<OwnerDashboardPageProps> = ({
  report,
  reportRange,
  customFrom,
  customTo,
  onChangeReportFilter,
  staff,
  storeName,
  upiVpa,
  onAddStaff,
  onToggleStaff,
  onSaveSettings,
  onChangePassword,
}) => {
  const [staffName, setStaffName] = useState('');
  const [staffPhone, setStaffPhone] = useState('');
  const [staffPass, setStaffPass] = useState('');

  const [editStoreName, setEditStoreName] = useState(storeName);
  const [editUpiVpa, setEditUpiVpa] = useState(upiVpa);
  const [savedMsg, setSavedMsg] = useState(false);

  const [curPass, setCurPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [passMsg, setPassMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleStaffSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffName || !staffPhone || !staffPass) return;
    await onAddStaff(staffName, staffPhone, staffPass);
    setStaffName('');
    setStaffPhone('');
    setStaffPass('');
  };

  const handleSettingsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveSettings(editStoreName, editUpiVpa);
    setSavedMsg(true);
    setTimeout(() => setSavedMsg(false), 3000);
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassMsg(null);
    try {
      await onChangePassword(curPass, newPass);
      setCurPass('');
      setNewPass('');
      setPassMsg({ type: 'ok', text: 'Password changed successfully.' });
    } catch (err: any) {
      setPassMsg({ type: 'err', text: err.message || 'Could not update password.' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">
            Shop Sales, Staff & Settings
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Showing business summary from {report ? `${report.from} to ${report.to}` : 'today'}.
          </p>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {RANGES.map((r) => (
            <button
              key={r.id}
              onClick={() => onChangeReportFilter(r.id, customFrom, customTo)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
                reportRange === r.id
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {reportRange === 'custom' && (
        <div className="smooth-card p-4 flex flex-wrap items-center gap-3 text-sm">
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            Select Dates:
          </span>
          <input
            type="date"
            value={customFrom}
            onChange={(e) => onChangeReportFilter('custom', e.target.value, customTo)}
            className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl text-xs font-medium"
          />
          <span className="text-slate-400">to</span>
          <input
            type="date"
            value={customTo}
            onChange={(e) => onChangeReportFilter('custom', customFrom, e.target.value)}
            className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl text-xs font-medium"
          />
        </div>
      )}

      {report && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
            <div className="smooth-card p-4">
              <div className="flex justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                <span>Total Orders</span>
                <ShoppingBag className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              </div>
              <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-2">
                {report.ordersCount}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {report.deliveredCount} delivered
              </p>
            </div>
            <div className="smooth-card p-4">
              <div className="flex justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                <span>Total Business</span>
                <IndianRupee className="w-4 h-4 text-slate-700 dark:text-slate-300" />
              </div>
              <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-2">
                ₹{report.totalSalesBilled}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Received: ₹{report.totalCollected}
              </p>
            </div>
            <div className="smooth-card p-4">
              <div className="flex justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                <span>UPI Received</span>
                <IndianRupee className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              </div>
              <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-2">
                ₹{report.upiCollected}
              </p>
            </div>
            <div className="smooth-card p-4">
              <div className="flex justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                <span>Cash Received</span>
                <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              </div>
              <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-2">
                ₹{report.cashCollected}
              </p>
            </div>
            <div className="smooth-card p-4 col-span-2 lg:col-span-1">
              <div className="flex justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                <span>Balance to Collect</span>
                <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              </div>
              <p className="text-2xl font-bold text-amber-700 dark:text-amber-400 mt-2">
                ₹{report.pendingDuesTotal}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {report.activeOrdersCount} pending orders
              </p>
            </div>
          </div>

          {report.unclaimedOver30Days.length > 0 && (
            <div className="smooth-card p-5 space-y-3">
              <h2 className="font-bold text-slate-900 dark:text-slate-100 text-sm flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-500" /> Clothes Not Picked Up (&gt; 30 Days)
              </h2>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {report.unclaimedOver30Days.map((item) => (
                  <div key={item.id} className="py-2.5 flex items-center justify-between text-sm">
                    <div>
                      <span className="font-bold text-slate-900 dark:text-slate-100">
                        {item.orderNumber}
                      </span>
                      <span className="mx-2 text-xs bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded font-semibold">
                        Rack {item.rackLocation}
                      </span>
                      <span className="text-slate-600 dark:text-slate-300">
                        {item.customerName} ({item.customerPhone})
                      </span>
                    </div>
                    <span className="font-bold text-slate-900 dark:text-slate-100">
                      ₹{item.totalAmount}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="smooth-card p-5 space-y-4">
          <div>
            <h2 className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Users className="w-4 h-4 text-indigo-600 dark:text-indigo-400" /> Counter Staff Logins
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Give your counter staff their own login to create bills (they cannot view your sales totals).
            </p>
          </div>

          <form onSubmit={handleStaffSubmit} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              placeholder="Staff Name"
              value={staffName}
              onChange={(e) => setStaffName(e.target.value)}
              className="px-3 py-2 text-base sm:text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
              required
            />
            <input
              type="tel"
              inputMode="numeric"
              placeholder="Mobile Number"
              value={staffPhone}
              onChange={(e) => setStaffPhone(e.target.value)}
              className="px-3 py-2 text-base sm:text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
              required
            />
            <input
              type="password"
              placeholder="Create Password"
              value={staffPass}
              onChange={(e) => setStaffPass(e.target.value)}
              className="px-3 py-2 text-base sm:text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
              required
            />
            <button
              type="submit"
              className="sm:col-span-3 min-h-[42px] py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <UserPlus className="w-4 h-4" /> Create Staff Login
            </button>
          </form>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {staff.map((member) => (
              <div key={member.id} className="py-2.5 flex items-center justify-between text-sm">
                <div>
                  <p className="font-bold text-slate-900 dark:text-slate-100">{member.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {member.phone} · {member.role === 'OWNER' ? 'Shop Owner' : 'Counter Staff'}
                  </p>
                </div>
                {member.role !== 'OWNER' && (
                  <button
                    onClick={() => onToggleStaff(member.id, !member.isActive)}
                    className={`px-3 py-1 rounded-full text-xs font-bold ${
                      member.isActive
                        ? 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300'
                        : 'bg-rose-50 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {member.isActive ? 'Active' : 'Blocked'}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-6">
          <div className="smooth-card p-5 space-y-4">
            <h2 className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Settings className="w-4 h-4 text-indigo-600 dark:text-indigo-400" /> Shop Name & UPI Payment ID
            </h2>
            <form onSubmit={handleSettingsSubmit} className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Shop Name (shown on WhatsApp receipts)
                </label>
                <input
                  type="text"
                  value={editStoreName}
                  onChange={(e) => setEditStoreName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-base sm:text-sm bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Shop UPI ID (PhonePe / GPay / Paytm)
                </label>
                <input
                  type="text"
                  value={editUpiVpa}
                  onChange={(e) => setEditUpiVpa(e.target.value)}
                  placeholder="e.g. 9876543210@ybl"
                  className="w-full px-3.5 py-2.5 text-base sm:text-sm bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
                />
              </div>
              <button
                type="submit"
                className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 dark:hover:bg-indigo-700 text-white text-xs font-bold"
              >
                Save Shop Details
              </button>
              {savedMsg && (
                <span className="ml-3 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                  Saved!
                </span>
              )}
            </form>
          </div>

          <div className="smooth-card p-5 space-y-4">
            <h2 className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-indigo-600 dark:text-indigo-400" /> Change Your Login Password
            </h2>
            <form onSubmit={handlePasswordSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="password"
                placeholder="Old Password"
                value={curPass}
                onChange={(e) => setCurPass(e.target.value)}
                className="px-3.5 py-2.5 text-base sm:text-sm bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
                required
              />
              <input
                type="password"
                placeholder="New Password (min 6 letters)"
                value={newPass}
                onChange={(e) => setNewPass(e.target.value)}
                className="px-3.5 py-2.5 text-base sm:text-sm bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
                required
              />
              <div className="sm:col-span-2 flex items-center gap-3">
                <button
                  type="submit"
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
                >
                  Save New Password
                </button>
                {passMsg && (
                  <span
                    className={`text-xs font-bold ${
                      passMsg.type === 'ok'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {passMsg.text}
                  </span>
                )}
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
