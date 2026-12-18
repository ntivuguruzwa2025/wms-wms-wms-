import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useWMS } from '../context/WMSContext';
import { Activity, Trash2, Search, Download, Filter } from 'lucide-react';
import { useTranslation } from '../hooks/useTranslation';
import { roleLabel, actionLabel, statusLabel } from '../utils/format';

export default function ActivityLogs() {
  const { currentUser } = useAuth();
  const { activityLogs, deleteNotification, clearAllNotifications } = useWMS();
  const { t, fmtDateTime } = useTranslation();

  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [actionFilter, setActionFilter] = useState('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  if (currentUser?.role === 'CAPTURER') {
    return (
      <div className="p-8 text-center bg-white rounded-3xl shadow-xs">
        <h2 className="text-xl font-bold text-rose-600">{t.accessRestricted}</h2>
        <p className="text-slate-700 mt-2">{t.accessRestrictedLogs}</p>
      </div>
    );
  }

  // Extract unique action types for filter dropdown
  const uniqueActions = Array.from(new Set(activityLogs.map(l => l.action)));

  const filteredLogs = activityLogs.filter(log => {
    const matchesSearch = 
      log.userName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      log.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
      log.action.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesRole = roleFilter === 'ALL' || log.role === roleFilter;
    const matchesAction = actionFilter === 'ALL' || log.action === actionFilter;

    const logDate = log.timestamp.split('T')[0];
    const matchesStartDate = !startDate || logDate >= startDate;
    const matchesEndDate = !endDate || logDate <= endDate;

    return matchesSearch && matchesRole && matchesAction && matchesStartDate && matchesEndDate;
  });

  const exportToCSV = () => {
    const headers = [t.actionIdLabel, t.userLabel, t.roleLabelText, t.actionLabel, t.descriptionLabel, t.timestamp, t.resultLabel];
    const rows = filteredLogs.map(l => [
      l.activityId,
      `"${l.userName}"`,
      roleLabel(t, l.role),
      actionLabel(t, l.action),
      `"${l.description.replace(/"/g, '""')}"`,
      l.timestamp,
      statusLabel(t, l.result)
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    const fileSlug = t.activityLogsTitle.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    link.setAttribute('download', `${fileSlug}_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">{t.activityLogsTitle}</h1>
          <p className="text-sm text-slate-700">{t.activityLogsSubtitleFull}</p>
        </div>
        <div className="flex items-center space-x-3">
          <button
            onClick={exportToCSV}
            className="flex items-center space-x-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl text-sm font-semibold transition-all shadow-md"
          >
            <Download className="w-4 h-4" />
            <span>{t.exportCsv}</span>
          </button>
          {activityLogs.length > 0 && (
            <button
              onClick={() => {
                if (window.confirm(t.clearLogsConfirm)) {
                  clearAllNotifications();
                }
              }}
              className="flex items-center space-x-2 bg-rose-600 hover:bg-rose-700 text-white px-4 py-2.5 rounded-xl text-sm font-semibold transition-all shadow-md"
            >
              <Trash2 className="w-4 h-4" />
              <span>{t.clearAllLogs}</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white rounded-3xl p-6 shadow-xs border border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="relative">
          <Search className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            placeholder={t.searchLogsPh}
            className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none"
          />
        </div>

        <div>
          <select
            value={roleFilter}
            onChange={e => setRoleFilter(e.target.value)}
            className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-700 focus:outline-none"
          >
            <option value="ALL">{t.allRoles}</option>
            <option value="SUPER_ADMIN">{t.roleSuperAdmin}</option>
            <option value="ADMIN">{t.roleAdmin}</option>
            <option value="CAPTURER">{t.roleCapturer}</option>
          </select>
        </div>

        <div>
          <select
            value={actionFilter}
            onChange={e => setActionFilter(e.target.value)}
            className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-700 focus:outline-none"
          >
            <option value="ALL">{t.allActions}</option>
            {uniqueActions.map(action => (
              <option key={action} value={action}>{actionLabel(t, action)}</option>
            ))}
          </select>
        </div>

        <div>
          <input
            type="date"
            value={startDate}
            onChange={e => setStartDate(e.target.value)}
            className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-700 focus:outline-none"
            placeholder={t.startDatePh}
          />
        </div>

        <div>
          <input
            type="date"
            value={endDate}
            onChange={e => setEndDate(e.target.value)}
            className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-700 focus:outline-none"
            placeholder={t.endDatePh}
          />
        </div>
      </div>

      {/* Logs Table */}
      <div className="bg-white rounded-3xl shadow-xs border border-slate-200 overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700 uppercase tracking-wider">
              <th className="p-4">{t.userLabel}</th>
              <th className="p-4">{t.roleLabelText}</th>
              <th className="p-4">{t.actionLabel}</th>
              <th className="p-4">{t.descriptionLabel}</th>
              <th className="p-4">{t.timestamp}</th>
              <th className="p-4">{t.resultLabel}</th>
              <th className="p-4 text-right">{t.actions}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {filteredLogs.map(log => (
              <tr key={log.activityId} className="hover:bg-slate-50">
                <td className="p-4 font-semibold text-slate-800">{log.userName}</td>
                <td className="p-4 text-slate-800 font-semibold">{roleLabel(t, log.role)}</td>
                <td className="p-4 text-blue-600 font-bold">{actionLabel(t, log.action)}</td>
                <td className="p-4 text-slate-800">{log.description}</td>
                <td className="p-4 text-slate-800">{fmtDateTime(log.timestamp)}</td>
                <td className="p-4">
                  <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${log.result === 'SUCCESS' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                    {statusLabel(t, log.result)}
                  </span>
                </td>
                <td className="p-4 text-right">
                  <button
                    onClick={() => deleteNotification(log.activityId)}
                    className="p-1.5 bg-slate-100 hover:bg-rose-100 text-slate-800 hover:text-rose-600 rounded-lg transition-colors"
                    title={t.deleteLogTitle}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </td>
              </tr>
            ))}
            {filteredLogs.length === 0 && (
              <tr>
                <td colSpan={7} className="p-8 text-center text-slate-400">{t.noLogsMatching}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
