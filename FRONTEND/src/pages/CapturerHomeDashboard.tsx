import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useWMS } from '../context/WMSContext';
import { useTranslation } from '../hooks/useTranslation';
import { todayKigali, kigaliDateDaysAgo } from '../utils/kigaliDate';
import {
  Users, UserPlus, CalendarCheck, DollarSign, CreditCard, MapPin,
  RefreshCw, ClipboardList, Bell, TrendingUp, CheckCircle2
} from 'lucide-react';

export default function CapturerHomeDashboard() {
  const navigate = useNavigate();
  const { currentUser, users, locations } = useAuth();
  const { workers, attendanceRecords, earnings, payments, activityLogs, pendingSyncCount, unreadNotificationCount } = useWMS();
  const { t, tr, fmtCurrency, fmtNumber } = useTranslation();
  const [workerTypes, setWorkerTypes] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    fetch('/api/worker-types')
      .then(r => r.json())
      .then(data => { if (active) setWorkerTypes(Array.isArray(data?.workerTypes) ? data.workerTypes : []); })
      .catch(() => { if (active) setWorkerTypes([]); });
    return () => { active = false; };
  }, []);

  const myWorkers = useMemo(() => workers.filter(w => w.capturerId === currentUser?.uid), [workers, currentUser?.uid]);
  const activeWorkers = useMemo(() => myWorkers.filter(w => !w.archivedAt), [myWorkers]);
  const todayStr = todayKigali();
  const registeredToday = useMemo(() => myWorkers.filter(w => (w.registrationDate || w.createdAt?.split('T')[0]) === todayStr).length, [myWorkers, todayStr]);
  const myWorkerIds = useMemo(() => new Set(myWorkers.map(w => w.workerId)), [myWorkers]);
  const myAttendance = useMemo(() => attendanceRecords.filter(a => myWorkerIds.has(a.workerId)), [attendanceRecords, myWorkerIds]);
  const presentToday = useMemo(() => myAttendance.filter(a => a.attendanceDate === todayStr && a.status === 'PRESENT').length, [myAttendance, todayStr]);
  const absentToday = useMemo(() => myAttendance.filter(a => a.attendanceDate === todayStr && a.status === 'ABSENT').length, [myAttendance, todayStr]);
  const myEarnings = useMemo(() => earnings.filter(e => myWorkerIds.has(e.workerId)).reduce((s, e) => s + Number(e.totalAmount || 0), 0), [earnings, myWorkerIds]);
  const myUnpaid = useMemo(() => payments.filter(p => myWorkerIds.has(p.workerId) && p.paymentStatus !== 'Paid').reduce((s, p) => s + Number(p.remainingBalance || 0), 0), [payments, myWorkerIds]);
  const personalLogs = useMemo(() => activityLogs.filter(l => l.userId === currentUser?.uid).slice(0, 6), [activityLogs, currentUser?.uid]);
  const assignedLocationName = currentUser?.assignedLocationName || locations.find(l => l.locationId === currentUser?.assignedLocationId)?.name || '—';

  const quickActions = [
    { label: t.registerWorker, icon: UserPlus, path: '/workers', color: 'bg-emerald-50 text-emerald-700' },
    { label: t.recordAttendance, icon: CalendarCheck, path: '/attendance', color: 'bg-blue-50 text-blue-700' },
    { label: t.myWorkers, icon: Users, path: '/workers', color: 'bg-cyan-50 text-cyan-700' },
    { label: t.myEarnings, icon: DollarSign, path: '/earnings', color: 'bg-purple-50 text-purple-700' },
    { label: t.myReports, icon: ClipboardList, path: '/reports', color: 'bg-violet-50 text-violet-700' },
    { label: t.sync, icon: RefreshCw, path: '/sync-status', color: 'bg-orange-50 text-orange-700' },
    { label: t.profile, icon: Users, path: '/profile', color: 'bg-slate-50 text-slate-700' },
    { label: 'My History', icon: ClipboardList, path: `/capturers/${currentUser?.uid || ''}`, color: 'bg-teal-50 text-teal-700' },
  ];

  const stats = [
    { label: t.myWorkers, value: activeWorkers.length, icon: Users, color: 'text-emerald-600 bg-emerald-50' },
    { label: 'Registered Today', value: registeredToday, icon: UserPlus, color: 'text-blue-600 bg-blue-50' },
    { label: t.presentToday, value: presentToday, icon: CheckCircle2, color: 'text-green-600 bg-green-50' },
    { label: t.absentToday, value: absentToday, icon: CalendarCheck, color: 'text-rose-600 bg-rose-50' },
    { label: t.totalEarnings, value: fmtCurrency(myEarnings), icon: DollarSign, color: 'text-purple-600 bg-purple-50' },
    { label: t.pendingUnpaidStat, value: fmtCurrency(myUnpaid), icon: CreditCard, color: 'text-amber-600 bg-amber-50' },
    { label: t.assignedLocation, value: assignedLocationName, icon: MapPin, color: 'text-teal-600 bg-teal-50' },
    { label: 'Pending Sync', value: pendingSyncCount, icon: RefreshCw, color: 'text-orange-600 bg-orange-50' },
  ];

  return (
    <div className="space-y-6">
      <div className="bg-gradient-to-r from-emerald-600 via-teal-600 to-slate-900 rounded-3xl p-8 text-white shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between">
        <div>
          <span className="px-3 py-1 bg-white/20 text-white text-xs font-semibold rounded-full uppercase tracking-wider">
            {tr(t.welcomePortal, { role: t.roleCapturer })}
          </span>
          <h1 className="text-3xl font-bold mt-2">{tr(t.welcomeBackMsg, { name: currentUser?.fullName || '' })}</h1>
          <p className="text-emerald-100 text-sm mt-1">Field operations workspace for worker registration, attendance, and personal records.</p>
          <p className="text-emerald-100 text-sm mt-2 flex items-center gap-1.5 font-semibold">
            <MapPin className="w-4 h-4" /> {t.assignedLocation}: {assignedLocationName}
          </p>
        </div>
        <div className="mt-4 md:mt-0 bg-white/10 rounded-2xl px-4 py-3 flex items-center gap-2">
          <Bell className="w-5 h-5" />
          <span className="text-sm font-semibold">{unreadNotificationCount} unread notifications</span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((stat, idx) => {
          const Icon = stat.icon;
          return (
            <div key={idx} className="bg-white rounded-2xl p-5 shadow-xs border border-slate-200 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">{stat.label}</p>
                <h3 className="text-2xl font-bold text-slate-800 mt-1">{stat.value}</h3>
              </div>
              <div className={`w-11 h-11 rounded-2xl flex items-center justify-center ${stat.color}`}>
                <Icon className="w-5 h-5" />
              </div>
            </div>
          );
        })}
      </div>

      <div className="bg-white rounded-3xl p-6 shadow-xs border border-slate-200">
        <h2 className="text-lg font-bold text-slate-800 mb-4">Field Quick Actions</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {quickActions.map((action, idx) => {
            const Icon = action.icon;
            return (
              <button
                key={idx}
                onClick={() => navigate(action.path)}
                className={`flex items-center gap-3 p-4 rounded-2xl border border-slate-200 hover:shadow-md transition-all text-left ${action.color}`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-sm font-semibold">{action.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-3xl p-6 shadow-xs border border-slate-200">
          <h3 className="text-lg font-bold text-slate-800 mb-4">Authorized Worker Types</h3>
          <div className="flex flex-wrap gap-2">
            {workerTypes.length > 0 ? workerTypes.map(type => (
              <span key={type} className="px-3 py-1.5 bg-emerald-50 text-emerald-700 rounded-full text-sm font-semibold">{type}</span>
            )) : <p className="text-sm text-slate-400">No worker types available.</p>}
          </div>
          <button onClick={() => navigate('/workers')} className="mt-4 px-4 py-2 bg-emerald-600 text-white rounded-xl text-sm font-semibold">
            {t.registerWorker}
          </button>
        </div>

        <div className="bg-white rounded-3xl p-6 shadow-xs border border-slate-200">
          <h3 className="text-lg font-bold text-slate-800 mb-4">Pending Offline Synchronization</h3>
          <div className="flex items-center justify-between p-4 bg-orange-50 border border-orange-200 rounded-2xl">
            <div>
              <p className="text-sm font-semibold text-orange-800">{pendingSyncCount} queued records</p>
              <p className="text-xs text-orange-700">Sync when online to avoid data loss.</p>
            </div>
            <button onClick={() => navigate('/sync-status')} className="px-4 py-2 bg-orange-600 text-white rounded-xl text-sm font-semibold">
              {t.syncNow}
            </button>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-3xl p-6 shadow-xs border border-slate-200">
        <h3 className="text-lg font-bold text-slate-800 mb-4">My Registered Workers</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm min-w-[520px]">
            <thead>
              <tr className="bg-slate-50 text-xs uppercase text-slate-500">
                <th className="p-3">{t.workerName}</th>
                <th className="p-3">{t.workerType}</th>
                <th className="p-3">{t.dailyRate}</th>
                <th className="p-3">{t.status}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {activeWorkers.slice(0, 8).map(w => (
                <tr key={w.workerId} className="hover:bg-slate-50">
                  <td className="p-3 font-semibold text-slate-800">{w.fullName}</td>
                  <td className="p-3 text-slate-600">{w.workerType || '—'}</td>
                  <td className="p-3 text-slate-600">{fmtCurrency(w.dailyRate || 0)}</td>
                  <td className="p-3">
                    <span className="px-2 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-700">{t.active}</span>
                  </td>
                </tr>
              ))}
              {activeWorkers.length === 0 && <tr><td colSpan={4} className="p-6 text-center text-slate-400">{t.noWorkersYet}</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-white rounded-3xl p-6 shadow-xs border border-slate-200">
        <h3 className="text-lg font-bold text-slate-800 mb-4">{t.recentActivity}</h3>
        <div className="space-y-3">
          {personalLogs.map(log => (
            <div key={log.activityId} className="flex items-center justify-between p-3 bg-slate-50 rounded-xl text-sm">
              <div>
                <p className="font-semibold text-slate-800">{log.action}</p>
                <p className="text-xs text-slate-500">{log.description}</p>
              </div>
              <span className="text-xs text-slate-400">{new Date(log.timestamp).toLocaleString()}</span>
            </div>
          ))}
          {personalLogs.length === 0 && <p className="text-sm text-slate-400 text-center py-4">{t.noRecentActivityMsg}</p>}
        </div>
      </div>
    </div>
  );
}
