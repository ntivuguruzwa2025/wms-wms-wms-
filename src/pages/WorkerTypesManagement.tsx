import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useWMS } from '../context/WMSContext';
import { useTranslation } from '../hooks/useTranslation';
import { CheckCircle, XCircle, Trash2 } from 'lucide-react';

export default function WorkerTypesManagement() {
  const { currentUser } = useAuth();
  const { updateWorkerTypeRate, logActivity } = useWMS();
  const { t, fmtCurrency } = useTranslation();

  const [typeName, setTypeName] = useState('');
  const [dailyRate, setDailyRate] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [workerTypes, setWorkerTypes] = useState<{ workerType: string; dailyRate: number }[]>([]);

  // Permission check
  if (currentUser?.role !== 'SUPER_ADMIN' && currentUser?.role !== 'ADMIN') {
    return (
      <div className="p-8 text-center bg-white rounded-3xl shadow-xs">
        <h2 className="text-xl font-bold text-rose-600">{t.accessRestricted}</h2>
        <p className="text-slate-700 mt-2">{t.onlySuperAdminAdmins}</p>
      </div>
    );
  }

  const loadWorkerTypes = async () => {
    try {
      const res = await fetch('/api/worker-types', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('wms_auth_token') || sessionStorage.getItem('wms_auth_token') || ''}`
        }
      });
      let data: any = {};
      try {
        data = await res.json();
      } catch {
        data = {};
      }
      setWorkerTypes(data.workerTypes || []);
    } catch {
      setWorkerTypes([]);
    }
  };

  // Fetch worker types from API on mount
  useEffect(() => {
    loadWorkerTypes();
  }, []);

  const handleCreate = async () => {
    setFeedback(null);

    if (!typeName.trim()) {
      setFeedback({ type: 'error', text: t.workerTypeNameRequired });
      return;
    }

    const rateNumber = Number(dailyRate);
    if (!Number.isFinite(rateNumber) || rateNumber <= 0) {
      setFeedback({ type: 'error', text: t.invalidDailyRate });
      return;
    }

    try {
      const res = await fetch('/api/worker-types', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('wms_auth_token') || sessionStorage.getItem('wms_auth_token') || ''}`
        },
        body: JSON.stringify({ workerType: typeName.trim().toUpperCase(), dailyRate: rateNumber })
      });
      let data: any = {};
      try {
        data = await res.json();
      } catch {
        throw new Error('Server returned an empty or invalid response.');
      }
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error?.message || data.message || t.workerTypeExists || 'A worker type with this name already exists' });
        return;
      }

      updateWorkerTypeRate(typeName.trim().toUpperCase(), rateNumber);
      await loadWorkerTypes();
      setTypeName('');
      setDailyRate('');
      setFeedback({ type: 'success', text: t.workerTypeSaved });
      logActivity('CREATE_WORKER_TYPE', `Created worker type ${typeName.trim().toUpperCase()} with daily rate ${rateNumber} RWF`, typeName, 'SUCCESS');
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'An error occurred' });
    }
  };

  const handleDelete = async (workerType: string) => {
    setFeedback(null);
    try {
      const res = await fetch(`/api/worker-types/${encodeURIComponent(workerType)}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('wms_auth_token') || sessionStorage.getItem('wms_auth_token') || ''}`
        }
      });
      let data: any = {};
      try {
        data = await res.json();
      } catch {
        throw new Error('Server returned an empty or invalid response.');
      }
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error?.message || data.message || 'Failed to delete worker type' });
        return;
      }
      await loadWorkerTypes();
      setFeedback({ type: 'success', text: t.workerTypeDeleted || 'Worker type deleted successfully' });
      logActivity('DELETE_WORKER_TYPE', `Deleted worker type ${workerType}`, workerType, 'SUCCESS');
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'An error occurred' });
    }
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border text-sm font-semibold ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle className="w-4 h-4 shrink-0" />
            ) : (
              <XCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-bold underline"
          >
            {t.dismiss}
          </button>
        </div>
      )}

      {/* Worker Type Creation Form */}
      <div className="bg-white rounded-xl p-6 shadow-xs border border-slate-200">
        <h3 className="text-lg font-bold text-slate-800 mb-4">{t.addWorkerType}</h3>
        <form onSubmit={e => { e.preventDefault(); handleCreate(); }} className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 items-end">
            <div className="flex-1">
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">{t.workerTypeName}</label>
              <input
                type="text"
                required
                value={typeName}
                onChange={e => setTypeName(e.target.value)}
                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                placeholder="Enter worker type (e.g. MASON)"
              />
            </div>
            <div className="flex-1">
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">{t.dailyPaymentRate}</label>
              <input
                type="number"
                min={1}
                required
                value={dailyRate}
                onChange={e => setDailyRate(e.target.value)}
                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                placeholder="Daily rate (FRW)"
              />
            </div>
            <button
              type="submit"
              className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-xl text-sm font-semibold shadow-lg shadow-blue-600/30"
            >
              Create
            </button>
          </div>
          <p className="text-xs text-slate-700">{t.rateAppliesToFutureOnly}</p>
        </form>
      </div>

      {/* Worker Types Table */}
      <div className="bg-white rounded-3xl shadow-xs border border-slate-200 overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700 uppercase tracking-wider">
              <th className="p-4">{t.workerType}</th>
              <th className="p-4">{t.dailyRate}</th>
              <th className="p-4">{t.actions}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {workerTypes.map((type: { workerType: string; dailyRate: number }) => (
              <tr key={type.workerType} className="hover:bg-slate-50">
                <td className="p-4 font-semibold text-slate-800">
                  {type.workerType}
                </td>
                <td className="p-4 font-semibold text-slate-800">
                  {fmtCurrency(type.dailyRate)}
                </td>
                <td className="p-4 flex items-center space-x-2">
                  <button
                    onClick={() => handleDelete(type.workerType)}
                    className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-xl text-xs font-bold transition-all flex items-center space-x-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{t.delete}</span>
                  </button>
                </td>
              </tr>
            ))}
            {workerTypes.length === 0 && (
              <tr>
                <td colSpan={3} className="p-8 text-center text-slate-400">{t.noWorkerTypesAvailable || 'No worker types found'}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}