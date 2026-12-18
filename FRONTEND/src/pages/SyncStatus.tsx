import React, { useState } from 'react';
import { useWMS } from '../context/WMSContext';
import { offlineSyncService, SyncQueueItem } from '../services/offlineSync';
import { RefreshCw, Wifi, WifiOff, CheckCircle, AlertCircle } from 'lucide-react';
import { useTranslation } from '../hooks/useTranslation';

export default function SyncStatus() {
  const { isOnline, syncPendingQueue } = useWMS();
  const { t, tr, fmtDateTime } = useTranslation();
  const [queue, setQueue] = useState<SyncQueueItem[]>(() => offlineSyncService.getQueue());
  const [syncing, setSyncing] = useState(false);

  const handleSync = async () => {
    if (!isOnline) {
      alert(t.offlineCannotSync);
      return;
    }

    setSyncing(true);
    await syncPendingQueue();
    setQueue(offlineSyncService.getQueue());
    setSyncing(false);
    alert(t.syncSuccessMsg);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">{t.offlineSyncTitle}</h1>
        <p className="text-sm text-slate-700">{t.syncSubtitleFull}</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl p-6 shadow-xs border border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">{t.networkStatusLabel}</p>
            <h3 className={`text-xl font-bold mt-1 ${isOnline ? 'text-emerald-600' : 'text-amber-600'}`}>
              {isOnline ? t.onlineConnected : t.offlineMode}
            </h3>
          </div>
          <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${isOnline ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'}`}>
            {isOnline ? <Wifi className="w-6 h-6" /> : <WifiOff className="w-6 h-6" />}
          </div>
        </div>

        <div className="bg-white rounded-2xl p-6 shadow-xs border border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">{t.pendingSyncQueueLabel}</p>
            <h3 className="text-xl font-bold text-slate-800 mt-1">{tr(t.itemsWaiting, { count: queue.length })}</h3>
          </div>
          <div className="w-12 h-12 bg-blue-50 rounded-2xl flex items-center justify-center text-blue-600">
            {queue.length === 0 ? <CheckCircle className="w-6 h-6 text-emerald-600" /> : <AlertCircle className="w-6 h-6 text-amber-600" />}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-3xl p-6 shadow-xs border border-slate-200 flex items-center justify-between">
        <div>
          <h3 className="font-bold text-slate-800">{t.manualSyncLabel}</h3>
          <p className="text-xs text-slate-700 mt-0.5">{t.manualSyncDesc}</p>
        </div>
        <button
          onClick={handleSync}
          disabled={syncing}
          className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-xl font-semibold shadow-lg shadow-blue-600/30 flex items-center space-x-2 text-sm disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
          <span>{syncing ? t.synchronizing : t.syncNow}</span>
        </button>
      </div>

      <div className="bg-white rounded-3xl shadow-xs border border-slate-200 overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700 uppercase tracking-wider">
              <th className="p-4">{t.actionIdLabel}</th>
              <th className="p-4">{t.operationLabel}</th>
              <th className="p-4">{t.timestamp}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {queue.map(item => (
              <tr key={item.id} className="hover:bg-slate-50">
                <td className="p-4 font-mono text-xs text-slate-800">{item.id}</td>
                <td className="p-4 font-bold text-blue-600">{item.action}</td>
                <td className="p-4 text-slate-800">{fmtDateTime(item.timestamp)}</td>
              </tr>
            ))}
            {queue.length === 0 && (
              <tr>
                <td colSpan={3} className="p-8 text-center text-slate-400">{t.syncQueueCleanMsg}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
