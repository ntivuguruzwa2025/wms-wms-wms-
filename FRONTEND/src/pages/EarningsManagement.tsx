import React, { useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useWMS } from '../context/WMSContext';
import { DollarSign, TrendingUp } from 'lucide-react';
import { useTranslation } from '../hooks/useTranslation';

export default function EarningsManagement() {
  const { currentUser } = useAuth();
  const { earnings, settings, capturerAttendanceRecords, generateEarningsAndPayments } = useWMS();
  const { t, tr, fmtCurrency } = useTranslation();

  // Auto-generate earnings when the page becomes active so workers' earned money is visible
  useEffect(() => {
    if (earnings.length === 0) {
      generateEarningsAndPayments();
    }
  }, []);

  const isCapturer = currentUser?.role === 'CAPTURER';
  const myEarnings = isCapturer ? earnings.filter(e => e.capturerId === currentUser.uid) : earnings;

  const capturerRows = capturerAttendanceRecords
    .filter(a => !isCapturer || a.capturerId === currentUser?.uid)
    .reduce<{ capturerId: string; capturerName: string; presentDays: number; absentDays: number; dailyRate: number; totalAmount: number }[]>((rows, a) => {
      const existing = rows.find(r => r.capturerId === a.capturerId);
      if (existing) {
        if (a.status === 'PRESENT') { existing.presentDays += 1; existing.totalAmount += a.earnings; }
        else existing.absentDays += 1;
        return rows;
      }
      rows.push({
        capturerId: a.capturerId,
        capturerName: a.capturerName,
        presentDays: a.status === 'PRESENT' ? 1 : 0,
        absentDays: a.status === 'ABSENT' ? 1 : 0,
        dailyRate: a.dailyRate,
        totalAmount: a.earnings,
      });
      return rows;
    }, []);
  const capturerTotal = capturerRows.reduce((s, r) => s + r.totalAmount, 0);

  const totalEarnings = myEarnings.reduce((acc, curr) => acc + curr.totalAmount, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">{t.earningsManagement}</h1>
          <p className="text-sm text-slate-700">{tr(t.earningsSubtitle, { rate: fmtCurrency(settings.defaultDailyRate) })}</p>
        </div>
        {!isCapturer && (
          <button
            onClick={generateEarningsAndPayments}
            className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-xl font-semibold shadow-lg shadow-blue-600/30 flex items-center space-x-2 text-sm"
          >
            <TrendingUp className="w-4 h-4" />
            <span>{t.recalculateEarnings}</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl p-6 shadow-xs border border-slate-200">
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">{t.totalCalculatedEarnings}</p>
          <h3 className="text-3xl font-bold text-slate-800 mt-1">{fmtCurrency(totalEarnings)}</h3>
        </div>
        <div className="bg-white rounded-2xl p-6 shadow-xs border border-slate-200">
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">{t.dailyRateLabel}</p>
          <h3 className="text-3xl font-bold text-blue-600 mt-1">{fmtCurrency(settings.defaultDailyRate)} / {t.daysLabel}</h3>
        </div>
      </div>

      <div className="bg-white rounded-3xl shadow-xs border border-slate-200 overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700 uppercase tracking-wider">
              <th className="p-4">{t.workerName}</th>
              <th className="p-4">{t.presentDays}</th>
              <th className="p-4">{t.dailyRateLabel}</th>
              <th className="p-4">{t.periodLabel}</th>
              <th className="p-4">{t.totalAmount}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {myEarnings.map(earning => (
              <tr key={earning.earningId} className="hover:bg-slate-50">
                <td className="p-4 font-semibold text-slate-800">{earning.workerName}</td>
                <td className="p-4 text-slate-800 font-semibold">{earning.presentDays} {t.daysLabel}</td>
                <td className="p-4 text-slate-800">{fmtCurrency(earning.dailyRate)}</td>
                <td className="p-4 text-slate-800">{earning.periodStart} {t.toLabel} {earning.periodEnd}</td>
                <td className="p-4 font-bold text-emerald-600">{fmtCurrency(earning.totalAmount)}</td>
              </tr>
            ))}
            {myEarnings.length === 0 && (
              <tr>
                <td colSpan={5} className="p-8 text-center text-slate-400">{t.noEarningsMsg}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="bg-white rounded-3xl shadow-xs border border-slate-200 overflow-x-auto">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="font-bold text-slate-800 flex items-center gap-2"><DollarSign className="w-4 h-4 text-blue-600" />{t.capturerEarnings}</h2>
          <span className="font-bold text-emerald-600">{fmtCurrency(capturerTotal)}</span>
        </div>
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700 uppercase tracking-wider">
              <th className="p-4">{t.capturer}</th>
              <th className="p-4">{t.presentDays}</th>
              <th className="p-4">{t.absent}</th>
              <th className="p-4">{t.dailyRateLabel}</th>
              <th className="p-4">{t.totalAmount}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {capturerRows.map(row => (
              <tr key={row.capturerId}>
                <td className="p-4 font-semibold text-slate-800">{row.capturerName}</td>
                <td className="p-4 text-slate-800 font-semibold">{row.presentDays} {t.daysLabel}</td>
                <td className="p-4 text-slate-800 font-semibold">{row.absentDays} {t.daysLabel}</td>
                <td className="p-4 text-slate-800">{fmtCurrency(row.dailyRate)}</td>
                <td className="p-4 font-bold text-emerald-600">{fmtCurrency(row.totalAmount)}</td>
              </tr>
            ))}
            {capturerRows.length === 0 && (
              <tr><td colSpan={5} className="p-8 text-center text-slate-400">{t.noEarningsMsg}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
