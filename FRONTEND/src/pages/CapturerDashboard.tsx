import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, UserCheck, CalendarCheck, Users, ClipboardList, Check, X, LayoutDashboard, Repeat, Search, Filter } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useWMS } from '../context/WMSContext';
import { useTranslation } from '../hooks/useTranslation';
import { actionLabel, statusLabel } from '../utils/format';
import { WORKER_TYPE_LABEL_KEY, TASK_STATUSES, TASK_STATUS_LABEL_KEY } from '../utils/workerTypes';
import { todayKigali, kigaliDateDaysAgo } from '../utils/kigaliDate';
import type { TaskStatus } from '../types';

export default function CapturerDashboard() {
  const { capturerId } = useParams();
  const navigate = useNavigate();
  const { users, locations, currentUser } = useAuth();
  const {
    workers, attendanceRecords, capturerAttendanceRecords, earnings, payments,
    activityLogs, tasks, recordCapturerAttendance, assignTask, updateTaskStatus, logActivity,
  } = useWMS();
  const { t, tr, fmtCurrency, fmtNumber } = useTranslation();
  const [attDate, setAttDate] = useState(todayKigali());
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskDeadline, setTaskDeadline] = useState('');
  const [taskFeedback, setTaskFeedback] = useState('');
  const [selectedWorker, setSelectedWorker] = useState<string | null>(null);
  const [dateFilter, setDateFilter] = useState<'today' | 'week' | 'month' | 'custom'>('month');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const loggedCapturerRef = useRef<string | null>(null);

  const capturer = users.find(u => u.uid === capturerId && u.role === 'CAPTURER');
  const isAdmin = currentUser?.role === 'ADMIN' || currentUser?.role === 'SUPER_ADMIN';
  const isSelf = currentUser?.role === 'CAPTURER' && currentUser?.uid === capturerId;
  const canView = isAdmin || isSelf;

  const teamWorkers = useMemo(() => workers.filter(w => w.capturerId === capturerId), [workers, capturerId]);
  const activeWorkers = teamWorkers.filter(w => !w.archivedAt);
  const teamAttendance = useMemo(
    () => attendanceRecords.filter(a => teamWorkers.some(w => w.workerId === a.workerId)),
    [attendanceRecords, teamWorkers]
  );
  const capturerAttendance = useMemo(
    () => capturerAttendanceRecords.filter(a => a.capturerId === capturerId).sort((a, b) => b.attendanceDate.localeCompare(a.attendanceDate)),
    [capturerAttendanceRecords, capturerId]
  );
  const teamTasks = useMemo(
    () => tasks.filter(x => x.capturerId === capturerId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [tasks, capturerId]
  );
  const capturerLogs = useMemo(
    () => activityLogs.filter(l => l.userId === capturerId || l.relatedRecordId === capturerId).slice(0, 30),
    [activityLogs, capturerId]
  );
  const allCapturers = useMemo(() => users.filter(u => u.role === 'CAPTURER'), [users]);

  // Date range calculation
  const dateRange = useMemo(() => {
    const today = todayKigali();
    if (dateFilter === 'today') return { from: today, to: today };
    if (dateFilter === 'week') return { from: kigaliDateDaysAgo(6), to: today };
    if (dateFilter === 'month') return { from: kigaliDateDaysAgo(29), to: today };
    if (dateFilter === 'custom') {
      return {
        from: customFrom || kigaliDateDaysAgo(29),
        to: customTo || today,
      };
    }
    return { from: kigaliDateDaysAgo(29), to: today };
  }, [dateFilter, customFrom, customTo]);

  // Filtered attendance records for the selected date range
  const filteredTeamAttendance = useMemo(
    () => teamAttendance.filter(a => a.attendanceDate >= dateRange.from && a.attendanceDate <= dateRange.to),
    [teamAttendance, dateRange]
  );

  // Worker attendance summary - grouped by worker, each appears once
  const workerAttendanceSummary = useMemo(() => {
    const grouped: Record<string, {
      workerId: string;
      workerName: string;
      presentDays: number;
      absentDays: number;
      totalEarned: number;
    }> = {};

    filteredTeamAttendance.forEach(record => {
      const key = record.workerId;
      if (!grouped[key]) {
        const worker = teamWorkers.find(w => w.workerId === record.workerId);
        grouped[key] = {
          workerId: record.workerId,
          workerName: record.workerName || worker?.fullName || 'Unknown',
          presentDays: 0,
          absentDays: 0,
          totalEarned: 0,
        };
      }
      if (record.status === 'PRESENT') {
        grouped[key].presentDays += 1;
        // Use historical rate snapshot from the attendance record
        grouped[key].totalEarned += Number(record.earnings ?? record.dailyRate ?? 0);
      } else if (record.status === 'ABSENT') {
        grouped[key].absentDays += 1;
      }
    });

    return Object.values(grouped).sort((a, b) => a.workerName.localeCompare(b.workerName));
  }, [filteredTeamAttendance, teamWorkers]);

  // Summary totals
  const totalAssignedWorkers = activeWorkers.length;
  const totalPresentDays = workerAttendanceSummary.reduce((s, r) => s + r.presentDays, 0);
  const totalAbsentDays = workerAttendanceSummary.reduce((s, r) => s + r.absentDays, 0);
  const totalWorkerEarnings = workerAttendanceSummary.reduce((s, r) => s + r.totalEarned, 0);

  // Worker detail view
  const selectedWorkerData = useMemo(() => {
    if (!selectedWorker) return null;
    const worker = teamWorkers.find(w => w.workerId === selectedWorker);
    const workerRecords = filteredTeamAttendance
      .filter(a => a.workerId === selectedWorker)
      .sort((a, b) => a.attendanceDate.localeCompare(b.attendanceDate));
    const present = workerRecords.filter(a => a.status === 'PRESENT').length;
    const absent = workerRecords.filter(a => a.status === 'ABSENT').length;
    const total = workerRecords.reduce((s, a) => s + (a.status === 'PRESENT' ? Number(a.earnings ?? a.dailyRate ?? 0) : 0), 0);
    return { worker, records: workerRecords, present, absent, total };
  }, [selectedWorker, teamWorkers, filteredTeamAttendance]);

  // Record admin dashboard access in the activity log under the admin's own
  // authenticated identity (no impersonation, no capturer password). Guarded
  // by ref so it fires once per capturer view / switch.
  useEffect(() => {
    if (!capturerId || !canView || !isAdmin) return;
    if (loggedCapturerRef.current === capturerId) return;
    loggedCapturerRef.current = capturerId;
    logActivity('VIEW_CAPTURER_DASHBOARD', `Admin viewed capturer dashboard for ${capturer?.fullName || capturerId}`, capturerId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [capturerId, canView, isAdmin]);

  if (!capturer || !canView) {
    return (
      <div className="bg-white rounded-2xl p-6 border border-slate-200">
        <p className="text-sm text-slate-800">{t.accessDeniedOwn}</p>
        <button onClick={() => navigate(isAdmin ? '/capturers' : '/dashboard')} className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-xl text-sm font-semibold">{isAdmin ? t.backToCapturers : t.dashboard}</button>
      </div>
    );
  }

  const typeLabel = (type?: string) => type || '';
  const presentWorkerDays = teamAttendance.filter(a => a.status === 'PRESENT').length;
  const absentWorkerDays = teamAttendance.filter(a => a.status === 'ABSENT').length;
  const workerTotalEarned = teamAttendance.reduce((s, a) => s + (a.status === 'PRESENT' ? Number(a.earnings ?? a.dailyRate ?? 0) : 0), 0);
  const capturerPresent = capturerAttendance.filter(a => a.status === 'PRESENT').length;
  const capturerAbsent = capturerAttendance.filter(a => a.status === 'ABSENT').length;
  const capturerTotalEarned = capturerAttendance.reduce((s, a) => s + (a.status === 'PRESENT' ? Number(a.earnings ?? a.dailyRate ?? 0) : 0), 0);
  const teamPayments = payments.filter(p => p.capturerId === capturerId || teamWorkers.some(w => w.workerId === p.workerId));
  const totalPaid = teamPayments.reduce((s, p) => s + Number(p.amountPaid || 0), 0);
  const totalObligations = workerTotalEarned + capturerTotalEarned;
  const today = todayKigali();
  const weekStart = kigaliDateDaysAgo(6);
  const monthStart = kigaliDateDaysAgo(29);
  const summaryFor = (from: string, to: string) => {
    const rows = teamAttendance.filter(a => a.attendanceDate >= from && a.attendanceDate <= to);
    return {
      present: rows.filter(a => a.status === 'PRESENT').length,
      absent: rows.filter(a => a.status === 'ABSENT').length,
      earnings: rows.reduce((s, a) => s + (a.status === 'PRESENT' ? Number(a.earnings ?? a.dailyRate ?? 0) : 0), 0),
    };
  };
  const dailySummary = summaryFor(today, today);
  const weeklySummary = summaryFor(weekStart, today);
  const monthlySummary = summaryFor(monthStart, today);
  const attendanceByDate = Object.entries(
    teamAttendance.reduce<Record<string, { present: number; absent: number; earnings: number }>>((acc, a) => {
      if (!acc[a.attendanceDate]) acc[a.attendanceDate] = { present: 0, absent: 0, earnings: 0 };
      if (a.status === 'PRESENT') {
        acc[a.attendanceDate].present += 1;
        acc[a.attendanceDate].earnings += Number(a.earnings ?? a.dailyRate ?? 0);
      } else if (a.status === 'ABSENT') acc[a.attendanceDate].absent += 1;
      return acc;
    }, {})
  ).sort((a, b) => b[0].localeCompare(a[0]));

  const selectedCapturerRecord = capturerAttendance.find(a => a.attendanceDate === attDate);
  const handleCapturerAttendance = (status: 'PRESENT' | 'ABSENT') => {
    recordCapturerAttendance(capturer.uid, attDate, status);
  };
  const handleAssignTask = (e: React.FormEvent) => {
    e.preventDefault();
    const task = assignTask({ capturerId: capturer.uid, title: taskTitle, description: taskDesc, deadline: taskDeadline || undefined });
    if (task) {
      setTaskTitle(''); setTaskDesc(''); setTaskDeadline('');
      setTaskFeedback(t.taskCreatedSuccess);
    }
  };
  const rateHistory = activityLogs.filter(l =>
    (l.action === 'UPDATE_WORKER_RATE' || l.action === 'UPDATE_WORKER_TYPE_RATE' || l.action === 'UPDATE_CAPTURER') &&
    (l.relatedRecordId === capturerId || teamWorkers.some(w => w.workerId === l.relatedRecordId))
  ).slice(0, 20);

  return (
    <div className="space-y-6">
      {/* Admin View Banner + Nav Controls */}
      {isAdmin && !isSelf && (
        <div className="bg-emerald-100 border border-emerald-200 rounded-xl p-4 mb-5"><strong>{tr(t.adminViewBanner, { name: capturer.fullName })}</strong></div>
      )}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">{t.capturerDashboard}: {capturer.fullName}</h1>
          <p className="text-sm text-slate-700">{t.assignedLocation}: {capturer.assignedLocationName || locations.find(l => l.locationId === capturer.assignedLocationId)?.name || '—'}</p>
        </div>
        {isAdmin ? (
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={() => navigate('/dashboard')} className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-semibold flex items-center gap-2">
              <LayoutDashboard className="w-4 h-4" /> {t.returnToAdminDashboard}
            </button>
            <button onClick={() => navigate('/capturers')} className="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl text-sm font-semibold text-slate-700 flex items-center gap-2">
              <ArrowLeft className="w-4 h-4" /> {t.backToCapturers}
            </button>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
              <Repeat className="w-4 h-4 text-emerald-600" />
              <span>{t.switchCapturer}</span>
              <select value={capturerId} onChange={e => navigate('/capturers/' + e.target.value)} className="p-2 border border-slate-200 rounded-xl text-sm font-semibold bg-white">
                {allCapturers.map(c => <option key={c.uid} value={c.uid}>{c.fullName}</option>)}
              </select>
            </label>
          </div>
        ) : (
          <button onClick={() => navigate('/dashboard')} className="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl text-sm font-semibold text-slate-700 flex items-center gap-2">
            <ArrowLeft className="w-4 h-4" /> {t.dashboard}
          </button>
        )}
      </div>

      {/* 1. Capturer Information */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5">
        <h2 className="font-bold text-slate-800 mb-4 flex items-center gap-2"><UserCheck className="w-5 h-5 text-blue-600" />{t.capturerInformation}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
          <div><p className="text-xs uppercase text-slate-400 font-semibold">{t.fullName}</p><p className="font-semibold text-slate-800">{capturer.fullName}</p></div>
          <div><p className="text-xs uppercase text-slate-400 font-semibold">{t.assignedLocation}</p><p className="font-semibold text-slate-800">{capturer.assignedLocationName || '—'}</p></div>
          <div><p className="text-xs uppercase text-slate-400 font-semibold">{t.accountStatus}</p><p className="font-semibold text-emerald-600">{statusLabel(t, capturer.accountStatus)}</p></div>
          <div><p className="text-xs uppercase text-slate-400 font-semibold">{t.workerCount}</p><p className="font-semibold text-slate-800">{activeWorkers.length}</p></div>
        </div>
      </div>

      {/* 2. Worker Attendance Summary - Date Filter */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-bold text-slate-800 flex items-center gap-2"><Users className="w-5 h-5 text-indigo-600" />{'Worker Attendance Summary'}</h2>
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={() => setDateFilter('today')} className={`px-3 py-1.5 rounded-lg text-xs font-bold ${dateFilter === 'today' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700'}`}>{'Today'}</button>
            <button onClick={() => setDateFilter('week')} className={`px-3 py-1.5 rounded-lg text-xs font-bold ${dateFilter === 'week' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700'}`}>{'This Week'}</button>
            <button onClick={() => setDateFilter('month')} className={`px-3 py-1.5 rounded-lg text-xs font-bold ${dateFilter === 'month' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700'}`}>{'This Month'}</button>
            <button onClick={() => setDateFilter('custom')} className={`px-3 py-1.5 rounded-lg text-xs font-bold ${dateFilter === 'custom' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700'}`}>{'Custom'}</button>
            {dateFilter === 'custom' && (
              <>
                <input type="date" value={customFrom} onChange={e => setCustomFrom(e.target.value)} className="px-2 py-1 border border-slate-300 rounded-lg text-xs" />
                <span className="text-xs text-slate-500">{t.toLabel || 'to'}</span>
                <input type="date" value={customTo} onChange={e => setCustomTo(e.target.value)} className="px-2 py-1 border border-slate-300 rounded-lg text-xs" />
              </>
            )}
          </div>
        </div>

        {/* 3. Total Capturer Worker Earnings - Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-slate-50 rounded-xl p-3">
            <p className="text-xs font-semibold text-slate-700">{'Total Assigned Workers'}</p>
            <p className="text-xl font-bold text-slate-800">{totalAssignedWorkers}</p>
          </div>
          <div className="bg-emerald-50 rounded-xl p-3">
            <p className="text-xs font-semibold text-emerald-700">{t.presentDays || 'Present Days'}</p>
            <p className="text-xl font-bold text-emerald-800">{totalPresentDays}</p>
          </div>
          <div className="bg-rose-50 rounded-xl p-3">
            <p className="text-xs font-semibold text-rose-700">{t.absentDaysLabel}</p>
            <p className="text-xl font-bold text-rose-800">{totalAbsentDays}</p>
          </div>
          <div className="bg-blue-50 rounded-xl p-3">
            <p className="text-xs font-semibold text-blue-700">{t.totalMoneyEarned || 'Total Money Earned'}</p>
            <p className="text-xl font-bold text-blue-800">{fmtNumber(totalWorkerEarnings)}</p>
          </div>
        </div>

        {/* Worker Attendance Summary Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[600px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700 uppercase tracking-wider">
                <th className="p-3">{t.workerName}</th>
                <th className="p-3 text-center">{t.presentDays || 'Present Days'}</th>
                <th className="p-3 text-center">{t.absentDaysLabel}</th>
                <th className="p-3">{t.totalMoneyEarned || 'Total Money Earned (FRW)'}</th>
                <th className="p-3 text-center">{'Details'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {workerAttendanceSummary.map(row => (
                <tr key={row.workerId} className="hover:bg-slate-50">
                  <td className="p-3 font-semibold text-slate-800">{row.workerName}</td>
                  <td className="p-3 text-center text-emerald-700 font-semibold">{row.presentDays}</td>
                  <td className="p-3 text-center text-rose-700 font-semibold">{row.absentDays}</td>
                  <td className="p-3 font-bold text-emerald-600">{fmtNumber(row.totalEarned)}</td>
                  <td className="p-3 text-center">
                    <button
                      onClick={() => setSelectedWorker(selectedWorker === row.workerId ? null : row.workerId)}
                      className="px-3 py-1 bg-blue-50 text-blue-700 rounded-lg text-xs font-bold hover:bg-blue-100"
                    >
                      {selectedWorker === row.workerId ? 'Hide' : 'View'}
                    </button>
                  </td>
                </tr>
              ))}
              {workerAttendanceSummary.length === 0 && (
                <tr><td colSpan={5} className="p-8 text-center text-slate-400">{t.noAttendanceYet}</td></tr>
              )}
            </tbody>
          </table>
        </div>

        {/* 5. Worker Details View */}
        {selectedWorkerData && (
          <div className="bg-slate-50 rounded-xl p-4 border border-slate-200">
            <h3 className="font-bold text-slate-800 mb-3">
              {t.attendanceHistory || 'Attendance History'}: {selectedWorkerData.worker?.fullName}
            </h3>
            <div className="grid grid-cols-3 gap-3 mb-3">
              <div className="bg-white rounded-lg p-3">
                <p className="text-xs text-slate-500">{t.presentDays || 'Present'}</p>
                <p className="text-lg font-bold text-emerald-700">{selectedWorkerData.present}</p>
              </div>
              <div className="bg-white rounded-lg p-3">
                <p className="text-xs text-slate-500">{t.absentDaysLabel}</p>
                <p className="text-lg font-bold text-rose-700">{selectedWorkerData.absent}</p>
              </div>
              <div className="bg-white rounded-lg p-3">
                <p className="text-xs text-slate-500">{t.totalMoneyEarned || 'Total Earned'}</p>
                <p className="text-lg font-bold text-blue-700">{fmtNumber(selectedWorkerData.total)}</p>
              </div>
            </div>
            <div className="overflow-x-auto max-h-64 overflow-y-auto">
              <table className="w-full text-left text-sm border-collapse min-w-[500px]">
                <thead className="sticky top-0 bg-slate-100">
                  <tr className="text-xs uppercase text-slate-700">
                    <th className="p-2">{t.selectDate}</th>
                    <th className="p-2">{t.status}</th>
                    <th className="p-2">{t.dailyRate}</th>
                    <th className="p-2">{t.dailyEarnings}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {selectedWorkerData.records.map(r => (
                    <tr key={r.attendanceId}>
                      <td className="p-2">{r.attendanceDate}</td>
                      <td className="p-2">{statusLabel(t, r.status)}</td>
                      <td className="p-2">{fmtCurrency(r.dailyRate ?? 0)}</td>
                      <td className="p-2 font-semibold">{fmtCurrency(r.earnings ?? 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Capturer Attendance + Tasks + Activity (existing features preserved) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <h2 className="font-bold text-slate-800 flex items-center gap-2"><CalendarCheck className="w-5 h-5 text-emerald-600" />{t.capturerAttendance}</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
          <div className="bg-emerald-50 rounded-xl p-3"><p className="text-xs font-semibold text-emerald-700">{t.presentDays}</p><p className="text-xl font-bold text-emerald-800">{capturerPresent}</p></div>
          <div className="bg-rose-50 rounded-xl p-3"><p className="text-xs font-semibold text-rose-700">{t.absent}</p><p className="text-xl font-bold text-rose-800">{capturerAbsent}</p></div>
          <div className="bg-blue-50 rounded-xl p-3"><p className="text-xs font-semibold text-blue-700">{t.capturerEarnings}</p><p className="text-xl font-bold text-blue-800">{fmtCurrency(capturerTotalEarned)}</p></div>
          <div className="bg-purple-50 rounded-xl p-3"><p className="text-xs font-semibold text-purple-700">{t.dailyRateLabel}</p><p className="text-xl font-bold text-purple-800">{fmtCurrency(capturer.dailyRate || 5000)}</p></div>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-800 mb-1">{t.selectDate}</label>
            <input type="date" value={attDate} onChange={e => setAttDate(e.target.value)} className="p-2.5 border border-slate-200 rounded-xl text-sm" />
          </div>
          <button onClick={() => handleCapturerAttendance('PRESENT')} className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1 ${selectedCapturerRecord?.status === 'PRESENT' ? 'bg-emerald-600 text-white' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'}`}><Check className="w-3.5 h-3.5" />{t.present}</button>
          <button onClick={() => handleCapturerAttendance('ABSENT')} className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1 ${selectedCapturerRecord?.status === 'ABSENT' ? 'bg-rose-600 text-white' : 'bg-rose-50 text-rose-700 border border-rose-200'}`}><X className="w-3.5 h-3.5" />{t.absent}</button>
          <span className="text-xs text-slate-700">{tr(t.statusOnDate, { date: attDate })}: <strong>{selectedCapturerRecord ? statusLabel(t, selectedCapturerRecord.status) : t.notRecorded}</strong></span>
        </div>
      </div>

      {/* Team Workers List */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <h2 className="font-bold text-slate-800 flex items-center gap-2"><Users className="w-5 h-5 text-indigo-600" />{t.teamMembers}</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse min-w-[600px]">
            <thead><tr className="bg-slate-50 text-xs uppercase text-slate-700"><th className="p-2">{t.workerName}</th><th className="p-2">{t.workerType}</th><th className="p-2">{t.dailyRate}</th><th className="p-2">{t.status}</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {teamWorkers.map(w => (
                <tr key={w.workerId}><td className="p-2 font-semibold text-slate-800">{w.fullName}</td><td className="p-2">{typeLabel(w.workerType)}</td><td className="p-2">{fmtCurrency(w.dailyRate || 0)}</td><td className="p-2">{w.archivedAt ? t.archived : t.active}</td></tr>
              ))}
              {teamWorkers.length === 0 && <tr><td colSpan={4} className="p-4 text-center text-slate-400">{'No workers assigned'}</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {/* Tasks + Activity */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <h2 className="font-bold text-slate-800 flex items-center gap-2"><ClipboardList className="w-5 h-5 text-amber-600" />{t.assignedTasks}</h2>
        {taskFeedback && <p className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl p-2">{taskFeedback}</p>}
        {isAdmin && (
          <form onSubmit={handleAssignTask} className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
            <div><label className="block text-xs font-semibold text-slate-800 mb-1">{t.taskTitle}</label><input required value={taskTitle} onChange={e => setTaskTitle(e.target.value)} className="w-full p-2.5 border border-slate-200 rounded-xl text-sm" /></div>
            <div className="md:col-span-2"><label className="block text-xs font-semibold text-slate-800 mb-1">{t.taskDescription}</label><input required value={taskDesc} onChange={e => setTaskDesc(e.target.value)} className="w-full p-2.5 border border-slate-200 rounded-xl text-sm" /></div>
            <div><label className="block text-xs font-semibold text-slate-800 mb-1">{t.taskDeadline}</label><input type="date" value={taskDeadline} onChange={e => setTaskDeadline(e.target.value)} className="w-full p-2.5 border border-slate-200 rounded-xl text-sm" /></div>
            <div className="md:col-span-4"><button type="submit" className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-semibold">{t.assignTask}</button></div>
          </form>
        )}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse min-w-[760px]">
            <thead><tr className="bg-slate-50 text-xs uppercase text-slate-700"><th className="p-2">{t.taskTitle}</th><th className="p-2">{t.taskDescription}</th><th className="p-2">{t.taskAssignedDate}</th><th className="p-2">{t.taskDeadline}</th><th className="p-2">{t.taskStatus}</th><th className="p-2">{t.taskCompletedDate}</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {teamTasks.map(task => (
                <tr key={task.taskId}>
                  <td className="p-2 font-semibold text-slate-800">{task.title}</td>
                  <td className="p-2 text-slate-800">{task.description}</td>
                  <td className="p-2">{task.assignedDate}</td>
                  <td className="p-2">{task.deadline || '—'}</td>
                  <td className="p-2">
                    <select value={task.status} onChange={e => updateTaskStatus(task.taskId, e.target.value as TaskStatus)} className="p-1.5 border border-slate-200 rounded-lg text-xs">
                      {TASK_STATUSES.map(s => <option key={s} value={s}>{t[TASK_STATUS_LABEL_KEY[s]]}</option>)}
                    </select>
                  </td>
                  <td className="p-2">{task.completedAt ? task.completedAt.slice(0, 10) : '—'}</td>
                </tr>
              ))}
              {teamTasks.length === 0 && <tr><td colSpan={6} className="p-4 text-center text-slate-400">{t.noTasksYet}</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
