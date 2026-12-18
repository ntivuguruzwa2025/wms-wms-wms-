import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useWMS } from '../context/WMSContext';
import { Check, X, Save, Search, Filter } from 'lucide-react';
import { useTranslation } from '../hooks/useTranslation';
import { statusLabel } from '../utils/format';
import { todayKigali } from '../utils/kigaliDate';

export default function AttendanceManagement() {
  const { currentUser, users } = useAuth();
  const { workers, attendanceRecords, recordAttendance } = useWMS();
  const { t, tr, fmtNumber } = useTranslation();
  const [selectedDate, setSelectedDate] = useState(todayKigali());
  const [pending, setPending] = useState<Record<string, 'PRESENT' | 'ABSENT'>>({});
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  // Attendance History filters
  const [historyStartDate, setHistoryStartDate] = useState('');
  const [historyEndDate, setHistoryEndDate] = useState('');
  const [historyCapturerFilter, setHistoryCapturerFilter] = useState('');
  const [historySearch, setHistorySearch] = useState('');

  const isCapturer = currentUser?.role === 'CAPTURER';
  // A worker's location is always the assigned location of the CAPTURER they
  // belong to — never an individually entered value (falls back to the
  // snapshot stamped on the worker at registration).
  const workerLocationName = (worker: { capturerId: string; locationName?: string | null }) => {
    const capturer = users.find((u) => u.uid === worker.capturerId);
    return capturer?.assignedLocationName || capturer?.assignedLocation || worker.locationName || '-';
  };

  // Capturer name lookup
  const capturerName = (capturerId: string) => {
    const capturer = users.find((u) => u.uid === capturerId);
    return capturer?.fullName || capturerId || '-';
  };

  const myWorkers = useMemo(
    () => (isCapturer
      ? workers.filter(w => w.capturerId === currentUser?.uid && !w.archivedAt)
      : workers.filter(w => !w.archivedAt)),
    [workers, isCapturer, currentUser?.uid]
  );

  // Capturers list for filter dropdown (admins/super admins only)
  const capturersList = useMemo(
    () => users.filter(u => u.role === 'CAPTURER'),
    [users]
  );

  const pendingCount = Object.keys(pending).length;

  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (Object.keys(pending).length > 0) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [pending]);

  const savedStatus = (workerId: string) => {
    const record = attendanceRecords.find(a => a.workerId === workerId && a.attendanceDate === selectedDate);
    return record ? record.status : null;
  };

  const effectiveStatus = (workerId: string) => pending[workerId] || savedStatus(workerId);

  const handleDateChange = (nextDate: string) => {
    if (pendingCount > 0 && !window.confirm(t.unsavedWarning)) return;
    setPending({});
    setNotice(null);
    setSelectedDate(nextDate);
  };

  const handleSelect = (workerId: string, status: 'PRESENT' | 'ABSENT') => {
    setNotice(null);
    setPending(prev => {
      if (savedStatus(workerId) === status) {
        const next = { ...prev };
        delete next[workerId];
        return next;
      }
      return { ...prev, [workerId]: status };
    });
  };

  const handleSave = async () => {
    if (saving || pendingCount === 0) return;
    setSaving(true);
    setNotice(null);
    try {
      const failed: string[] = [];
      Object.entries(pending).forEach(([workerId, status]) => {
        const result = recordAttendance(workerId, selectedDate, status);
        if (!result.ok) failed.push(workerId);
      });
      if (failed.length > 0) {
        setPending(prev => {
          const next = { ...prev };
          failed.forEach(id => { delete next[id]; });
          return next;
        });
        setNotice({ kind: 'error', text: t.saveFailed });
      } else {
        setPending({});
        setNotice({ kind: 'success', text: t.saveSuccess });
      }
    } catch {
      setNotice({ kind: 'error', text: t.attendanceSaveFailedDetail });
    } finally {
      setSaving(false);
    }
  };

  const badgeClass = (status: string | null) =>
    status === 'PRESENT'
      ? 'bg-emerald-100 text-emerald-700'
      : status === 'ABSENT'
        ? 'bg-rose-100 text-rose-700'
        : 'bg-slate-100 text-slate-700';

  // Attendance History aggregation - grouped by worker
  const historyRows = useMemo(() => {
    // Filter records by role (capturers see only their own)
    let filteredRecords = attendanceRecords.filter(a =>
      !isCapturer || a.capturerId === currentUser?.uid
    );

    // Date range filter
    if (historyStartDate) {
      filteredRecords = filteredRecords.filter(a => a.attendanceDate >= historyStartDate);
    }
    if (historyEndDate) {
      filteredRecords = filteredRecords.filter(a => a.attendanceDate <= historyEndDate);
    }

    // Capturer filter (admin/super admin only)
    if (historyCapturerFilter && !isCapturer) {
      filteredRecords = filteredRecords.filter(a => a.capturerId === historyCapturerFilter);
    }

    // Group by worker
    const grouped: Record<string, {
      workerId: string;
      workerName: string;
      nationalId: string;
      capturerId: string;
      presentDays: number;
      absentDays: number;
      totalEarned: number;
    }> = {};

    filteredRecords.forEach(record => {
      const key = record.workerId || record.workerName || 'unknown';
      if (!grouped[key]) {
        // Find worker info from workers list
        const worker = workers.find(w => w.workerId === record.workerId);
        grouped[key] = {
          workerId: record.workerId,
          workerName: record.workerName || worker?.fullName || 'Unknown',
          nationalId: worker?.nationalId || '-',
          capturerId: record.capturerId || worker?.capturerId || '',
          presentDays: 0,
          absentDays: 0,
          totalEarned: 0,
        };
      }
      if (record.status === 'PRESENT') {
        grouped[key].presentDays += 1;
        // Use historical earnings rate (record.earnings or record.dailyRate), NOT current rate
        grouped[key].totalEarned += Number(record.earnings ?? record.dailyRate ?? 0);
      } else if (record.status === 'ABSENT') {
        grouped[key].absentDays += 1;
      }
    });

    // Apply search filter
    let rows = Object.values(grouped);
    if (historySearch.trim()) {
      const q = historySearch.trim().toLowerCase();
      rows = rows.filter(r => {
        const worker = workers.find(w => w.workerId === r.workerId);
        const phone = worker?.phoneNumber || '';
        return r.workerName.toLowerCase().includes(q) ||
               r.nationalId.toLowerCase().includes(q) ||
               phone.toLowerCase().includes(q);
      });
    }

    return rows.sort((a, b) => a.workerName.localeCompare(b.workerName));
  }, [attendanceRecords, workers, isCapturer, currentUser?.uid, historyStartDate, historyEndDate, historyCapturerFilter, historySearch]);

  // Total money earned across all workers in the filtered history
  const historyTotal = historyRows.reduce((sum, r) => sum + r.totalEarned, 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">{t.attendanceManagementTitle}</h1>
        <p className="text-sm text-slate-700">{t.attendanceSubtitle}</p>
      </div>

      {/* Attendance Recording Section - only for capturers */}
      {isCapturer && (
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-5">
        <div className="max-w-xs">
          <label htmlFor="attendance-date" className="block text-xs font-semibold text-slate-700 uppercase mb-1.5">
            {t.selectDate}
          </label>
          <input
            id="attendance-date"
            type="date"
            value={selectedDate}
            onChange={e => handleDateChange(e.target.value)}
            className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {notice && (
          <div
            role={notice.kind === 'error' ? 'alert' : 'status'}
            className={`p-3 rounded-xl border text-sm font-medium ${notice.kind === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'}`}
          >
            {notice.text}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[860px]">
            <thead>
              <tr className="bg-slate-100 border-b border-slate-200 text-xs font-semibold text-slate-800 uppercase tracking-wide">
                <th className="p-3">{t.fullName}</th>
                <th className="p-3">{t.nationalId}</th>
                <th className="p-3">{t.phone}</th>
                <th className="p-3">{t.assignedLocation}</th>
                <th className="p-3">{tr(t.statusOnDate, { date: selectedDate })}</th>
                <th className="p-3 text-center">{t.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {myWorkers.map(worker => {
                const saved = savedStatus(worker.workerId);
                const status = effectiveStatus(worker.workerId);
                const isPending = pending[worker.workerId] !== undefined;
                return (
                  <tr key={worker.workerId} className={isPending ? 'bg-amber-50/50' : 'hover:bg-slate-50'}>
                    <td className="p-3 font-semibold text-slate-800">
                      {worker.fullName}
                      {isPending && <span className="ml-2 text-[10px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">{t.pendingChanges}</span>}
                    </td>
                    <td className="p-3 text-slate-800 font-mono">{worker.nationalId}</td>
                    <td className="p-3 text-slate-800">{worker.phoneNumber}</td>
                    <td className="p-3 text-slate-800">{workerLocationName(worker)}</td>
                    <td className="p-3">
                      <span className={`px-3 py-1 rounded-full text-xs font-bold ${badgeClass(status)}`}>
                        {status ? statusLabel(t, status) : t.notRecorded}
                      </span>
                    </td>
                    <td className="p-3">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleSelect(worker.workerId, 'PRESENT')}
                          aria-pressed={status === 'PRESENT'}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition-colors ${status === 'PRESENT' ? 'bg-emerald-600 text-white shadow' : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200'}`}
                        >
                          <Check className="w-3.5 h-3.5" /><span>{t.present}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSelect(worker.workerId, 'ABSENT')}
                          aria-pressed={status === 'ABSENT'}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition-colors ${status === 'ABSENT' ? 'bg-rose-600 text-white shadow' : 'bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200'}`}
                        >
                          <X className="w-3.5 h-3.5" /><span>{t.absent}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {myWorkers.length === 0 && (
                <tr><td colSpan={6} className="p-8 text-center text-slate-400">{t.noActiveWorkers}</td></tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleSave}
            disabled={pendingCount === 0 || saving}
            className="inline-flex items-center gap-2 px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-semibold shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? t.saving : t.saveAttendance}</span>
          </button>
        </div>
      </div>
      )}

      {/* Attendance History Section - Enhanced with filters, grouping, capturer, present/absent counts */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-x-auto">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="font-bold text-slate-800">{t.attendanceHistory}</h2>
        </div>

        {/* Filters Row */}
        {(!isCapturer) && (
          <div className="px-5 py-3 border-b border-slate-100 flex flex-wrap gap-3 items-center">
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-slate-600">{'From'}:</label>
              <input
                type="date"
                value={historyStartDate}
                onChange={e => setHistoryStartDate(e.target.value)}
                className="px-3 py-1.5 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-slate-600">{'To'}:</label>
              <input
                type="date"
                value={historyEndDate}
                onChange={e => setHistoryEndDate(e.target.value)}
                className="px-3 py-1.5 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-slate-600">{t.capturer || 'Capturer'}:</label>
              <select
                value={historyCapturerFilter}
                onChange={e => setHistoryCapturerFilter(e.target.value)}
                className="px-3 py-1.5 border border-slate-300 rounded-lg text-sm"
              >
                <option value="">{'All Capturers'}</option>
                {capturersList.map(c => (
                  <option key={c.uid} value={c.uid}>{c.fullName}</option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2 ml-auto">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder={t.searchWorkersPh}
                value={historySearch}
                onChange={e => setHistorySearch(e.target.value)}
                className="px-3 py-1.5 border border-slate-300 rounded-lg text-sm w-48"
              />
            </div>
          </div>
        )}

        {/* Capturer (non-admin) simple date filter */}
        {isCapturer && (
          <div className="px-5 py-3 border-b border-slate-100 flex flex-wrap gap-3 items-center">
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-slate-600">{'From'}:</label>
              <input
                type="date"
                value={historyStartDate}
                onChange={e => setHistoryStartDate(e.target.value)}
                className="px-3 py-1.5 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-slate-600">{'To'}:</label>
              <input
                type="date"
                value={historyEndDate}
                onChange={e => setHistoryEndDate(e.target.value)}
                className="px-3 py-1.5 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div className="flex items-center gap-2 ml-auto">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder={t.searchWorkersPh}
                value={historySearch}
                onChange={e => setHistorySearch(e.target.value)}
                className="px-3 py-1.5 border border-slate-300 rounded-lg text-sm w-48"
              />
            </div>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[900px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700 uppercase tracking-wider">
                <th className="p-3">{t.workerName}</th>
                <th className="p-3">{t.nationalId}</th>
                {!isCapturer && <th className="p-3">{t.assignedCapturer || 'Assigned Capturer'}</th>}
                <th className="p-3 text-center">{t.presentDays || 'Present Days'}</th>
                <th className="p-3 text-center">{t.absentDaysLabel}</th>
                <th className="p-3">{t.totalMoneyEarned}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {historyRows.map(row => (
                <tr key={row.workerId} className="hover:bg-slate-50">
                  <td className="p-3 font-semibold text-slate-800">{row.workerName}</td>
                  <td className="p-3 text-slate-800 font-mono">{row.nationalId}</td>
                  {!isCapturer && (
                    <td className="p-3 text-slate-800">{capturerName(row.capturerId)}</td>
                  )}
                  <td className="p-3 text-center text-emerald-700 font-semibold">{row.presentDays}</td>
                  <td className="p-3 text-center text-rose-700 font-semibold">{row.absentDays}</td>
                  <td className="p-3 font-bold text-emerald-600">{fmtNumber(row.totalEarned)}</td>
                </tr>
              ))}
              {historyRows.length === 0 && (
                <tr><td colSpan={isCapturer ? 5 : 6} className="p-8 text-center text-slate-400">{t.noAttendanceYet}</td></tr>
              )}
            </tbody>
            {historyRows.length > 0 && (
              <tfoot>
                <tr className="bg-slate-50 border-t-2 border-slate-200">
                  <td className="p-3 font-bold text-slate-800" colSpan={isCapturer ? 2 : 3}>
                    {'Total'}
                  </td>
                  <td className="p-3 text-center font-bold text-emerald-700">
                    {historyRows.reduce((s, r) => s + r.presentDays, 0)}
                  </td>
                  <td className="p-3 text-center font-bold text-rose-700">
                    {historyRows.reduce((s, r) => s + r.absentDays, 0)}
                  </td>
                  <td className="p-3 font-bold text-emerald-600">{fmtNumber(historyTotal)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
}
