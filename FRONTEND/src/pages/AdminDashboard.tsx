import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useWMS } from '../context/WMSContext';
import { useTranslation } from '../hooks/useTranslation';
import { todayKigali, kigaliDateDaysAgo } from '../utils/kigaliDate';
import {
  Users, UserCheck, CalendarCheck, DollarSign, CreditCard, TrendingUp,
  FileText, FolderUp, Activity, ShieldAlert, RefreshCw, Settings as SettingsIcon,
  MapPin, Wrench, Bell, LayoutDashboard
} from 'lucide-react';
import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
  PieChart, Pie, Cell
} from 'recharts';

export default function AdminDashboard() {
  const navigate = useNavigate();
  const { currentUser, users, locations } = useAuth();
  const { workers, attendanceRecords, earnings, payments, activityLogs, settings, pendingSyncCount, unreadNotificationCount, generateEarningsAndPayments } = useWMS();
  const { t, tr, fmtCurrency, fmtNumber } = useTranslation();

  const capturers = useMemo(() => users.filter(u => u.role === 'CAPTURER'), [users]);
  const myWorkers = workers;
  const activeWorkers = useMemo(() => myWorkers.filter(w => !w.archivedAt), [myWorkers]);
  const archivedWorkers = useMemo(() => myWorkers.filter(w => w.archivedAt), [myWorkers]);
  const todayStr = todayKigali();
  const presentToday = useMemo(() => attendanceRecords.filter(a => a.attendanceDate === todayStr && a.status === 'PRESENT').length, [attendanceRecords, todayStr]);
  const absentToday = useMemo(() => attendanceRecords.filter(a => a.attendanceDate === todayStr && a.status === 'ABSENT').length, [attendanceRecords, todayStr]);
  const totalEarnings = useMemo(() => earnings.reduce((s, e) => s + Number(e.totalAmount || 0), 0), [earnings]);
  const unpaidAmount = useMemo(() => payments.filter(p => p.paymentStatus !== 'Paid').reduce((s, p) => s + Number(p.remainingBalance || 0), 0), [payments]);
  const paidAmount = useMemo(() => payments.filter(p => p.paymentStatus === 'Paid').reduce((s, p) => s + Number(p.amountPaid || 0), 0), [payments]);

  const attendanceTrend = useMemo(() => {
    const rows = [];
    for (let i = 6; i >= 0; i--) {
      const date = kigaliDateDaysAgo(i);
      rows.push({
        date: date.slice(5),
        present: attendanceRecords.filter(a => a.attendanceDate === date && a.status === 'PRESENT').length,
        absent: attendanceRecords.filter(a => a.attendanceDate === date && a.status === 'ABSENT').length,
      });
    }
    return rows;
  }, [attendanceRecords]);

  const paymentPie = [
    { name: t.paid, value: paidAmount, color: '#10b981' },
    { name: t.pendingUnpaidStat, value: unpaidAmount, color: '#f59e0b' },
  ];

  const quickActions = [
    { label: t.capturers, icon: UserCheck, path: '/capturers', color: 'bg-blue-50 text-blue-700' },
    { label: t.allWorkers, icon: Users, path: '/workers', color: 'bg-cyan-50 text-cyan-700' },
    { label: t.attendance, icon: CalendarCheck, path: '/attendance', color: 'bg-emerald-50 text-emerald-700' },
    { label: t.earnings, icon: DollarSign, path: '/earnings', color: 'bg-purple-50 text-purple-700' },
    { label: t.payments, icon: CreditCard, path: '/payments', color: 'bg-amber-50 text-amber-700' },
    { label: t.reports, icon: FileText, path: '/reports', color: 'bg-violet-50 text-violet-700' },
    { label: t.documents, icon: FolderUp, path: '/documents', color: 'bg-slate-50 text-slate-700' },
    { label: t.activity, icon: Activity, path: '/activity-logs', color: 'bg-rose-50 text-rose-700' },
    { label: t.security, icon: ShieldAlert, path: '/security', color: 'bg-red-50 text-red-700' },
    { label: t.locations, icon: MapPin, path: '/locations', color: 'bg-teal-50 text-teal-700' },
    { label: 'Worker Types', icon: Wrench, path: '/worker-types', color: 'bg-orange-50 text-orange-700' },
    { label: t.settings, icon: SettingsIcon, path: '/settings', color: 'bg-gray-50 text-gray-700' },
  ];

  const stats = [
    { label: t.activeWorkersStat, value: activeWorkers.length, icon: Users, color: 'text-blue-600 bg-blue-50', path: '/workers' },
    { label: t.activeCapturers, value: capturers.length, icon: UserCheck, color: 'text-emerald-600 bg-emerald-50', path: '/capturers' },
    { label: t.presentToday, value: presentToday, icon: CalendarCheck, color: 'text-green-600 bg-green-50', path: '/attendance' },
    { label: t.absentToday, value: absentToday, icon: CalendarCheck, color: 'text-rose-600 bg-rose-50', path: '/attendance' },
    { label: t.totalEarnings, value: fmtCurrency(totalEarnings), icon: DollarSign, color: 'text-purple-600 bg-purple-50', path: '/earnings' },
    { label: t.pendingUnpaidStat, value: fmtCurrency(unpaidAmount), icon: CreditCard, color: 'text-amber-600 bg-amber-50', path: '/payments' },
    { label: t.archivedWorkersStat, value: archivedWorkers.length, icon: Users, color: 'text-orange-600 bg-orange-50', path: '/workers' },
    { label: 'Pending Sync', value: pendingSyncCount, icon: RefreshCw, color: 'text-slate-600 bg-slate-100', path: '/sync-status' },
  ];

  return (
    <div className="space-y-6">
      <div className="bg-gradient-to-r from-blue-700 via-cyan-600 to-slate-900 rounded-3xl p-8 text-white shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between">
        <div>
          <span className="px-3 py-1 bg-white/20 text-white text-xs font-semibold rounded-full uppercase tracking-wider">
            {tr(t.welcomePortal, { role: t.roleAdmin })}
          </span>
          <h1 className="text-3xl font-bold mt-2">{tr(t.welcomeBackMsg, { name: currentUser?.fullName || '' })}</h1>
          <p className="text-blue-100 text-sm mt-1">Management workspace for workforce, capturer supervision, attendance, payments, and reports.</p>
        </div>
        <div className="mt-4 md:mt-0 flex flex-col sm:flex-row gap-3">
          <button onClick={generateEarningsAndPayments} className="bg-white text-blue-700 hover:bg-blue-50 font-semibold px-5 py-3 rounded-xl shadow-lg flex items-center gap-2 text-sm">
            <TrendingUp className="w-4 h-4" />
            <span>{t.calculatePeriodEarnings}</span>
          </button>
          <div className="bg-white/10 rounded-2xl px-4 py-3 flex items-center gap-2">
            <Bell className="w-5 h-5" />
            <span className="text-sm font-semibold">{unreadNotificationCount} unread</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((stat, idx) => {
          const Icon = stat.icon;
          return (
            <button key={idx} type="button" onClick={() => navigate(stat.path)} className="bg-white rounded-2xl p-5 shadow-xs border border-slate-200 flex items-center justify-between text-left hover:shadow-md transition-all">
              <div>
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">{stat.label}</p>
                <h3 className="text-2xl font-bold text-slate-800 mt-1">{stat.value}</h3>
              </div>
              <div className={`w-11 h-11 rounded-2xl flex items-center justify-center ${stat.color}`}>
                <Icon className="w-5 h-5" />
              </div>
            </button>
          );
        })}
      </div>

      <div className="bg-white rounded-3xl p-6 shadow-xs border border-slate-200">
        <h2 className="text-lg font-bold text-slate-800 mb-4">Management Quick Actions</h2>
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
          <h3 className="text-lg font-bold text-slate-800 mb-4">{t.attendanceTrends30Title}</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={attendanceTrend}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="date" stroke="#64748b" />
                <YAxis stroke="#64748b" />
                <Tooltip />
                <Line type="monotone" dataKey="present" name={t.present} stroke="#10b981" strokeWidth={3} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="absent" name={t.absent} stroke="#ef4444" strokeWidth={3} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-3xl p-6 shadow-xs border border-slate-200">
          <h3 className="text-lg font-bold text-slate-800 mb-4">{t.paymentDistributionTitle}</h3>
          <div className="h-72 flex items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={paymentPie} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={60} outerRadius={90} paddingAngle={5} label>
                  {paymentPie.map((entry, index) => <Cell key={index} fill={entry.color} />)}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-3xl p-6 shadow-xs border border-slate-200">
        <h3 className="text-lg font-bold text-slate-800 mb-4">Capturer Supervision</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm min-w-[640px]">
            <thead>
              <tr className="bg-slate-50 text-xs uppercase text-slate-500">
                <th className="p-3">{t.fullName}</th>
                <th className="p-3">{t.assignedLocation}</th>
                <th className="p-3">{t.workers}</th>
                <th className="p-3">{t.status}</th>
                <th className="p-3">{t.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {capturers.map(c => (
                <tr key={c.uid} className="hover:bg-slate-50">
                  <td className="p-3 font-semibold text-slate-800">{c.fullName}</td>
                  <td className="p-3 text-slate-600">{c.assignedLocationName || locations.find(l => l.locationId === c.assignedLocationId)?.name || '—'}</td>
                  <td className="p-3 text-slate-600">{workers.filter(w => w.capturerId === c.uid && !w.archivedAt).length}</td>
                  <td className="p-3">
                    <span className={`px-2 py-1 rounded-full text-xs font-bold ${c.accountStatus === 'Active' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                      {c.accountStatus}
                    </span>
                  </td>
                  <td className="p-3">
                    <button onClick={() => navigate('/capturers/' + c.uid)} className="px-3 py-1.5 bg-emerald-50 text-emerald-700 rounded-xl text-xs font-bold">
                      {t.viewDashboard}
                    </button>
                  </td>
                </tr>
              ))}
              {capturers.length === 0 && <tr><td colSpan={5} className="p-6 text-center text-slate-400">{t.noCapturersYet}</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-white rounded-3xl p-6 shadow-xs border border-slate-200">
        <h3 className="text-lg font-bold text-slate-800 mb-4">{t.recentActivity}</h3>
        <div className="space-y-3">
          {activityLogs.slice(0, 6).map(log => (
            <div key={log.activityId} className="flex items-center justify-between p-3 bg-slate-50 rounded-xl text-sm">
              <div>
                <p className="font-semibold text-slate-800">{log.action}</p>
                <p className="text-xs text-slate-500">{log.description}</p>
              </div>
              <span className="text-xs text-slate-400">{new Date(log.timestamp).toLocaleString()}</span>
            </div>
          ))}
          {activityLogs.length === 0 && <p className="text-sm text-slate-400 text-center py-4">{t.noRecentActivityMsg}</p>}
        </div>
      </div>
    </div>
  );
}
