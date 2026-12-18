import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useWMS } from '../context/WMSContext';
import { useTranslation } from '../hooks/useTranslation';
import { ShieldAlert, Database, Download, RotateCcw, Trash2, CheckCircle, AlertTriangle, Lock } from 'lucide-react';
import { createBackup, resetOperational, restoreBackup } from '../services/systemReset';

export default function SystemReset() {
  const { currentUser } = useAuth();
  const { resetOperationalData } = useWMS();
  const { t } = useTranslation();

  const [backupPassword, setBackupPassword] = useState('');
  const [backupId, setBackupId] = useState<string | null>(null);
  const [backupDate, setBackupDate] = useState<string | null>(null);
  const [backupCounts, setBackupCounts] = useState<Record<string, number> | null>(null);
  const [backupData, setBackupData] = useState<any>(null);
  const [backupStatus, setBackupStatus] = useState<'idle' | 'creating' | 'created' | 'failed'>('idle');
  const [backupError, setBackupError] = useState<string>('');

  const [showConfirm, setShowConfirm] = useState(false);
  const [password, setPassword] = useState('');
  const [phrase, setPhrase] = useState('');
  const [confirmBackup, setConfirmBackup] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetResult, setResetResult] = useState<any>(null);
  const [resetError, setResetError] = useState<string>('');

  const [restoring, setRestoring] = useState(false);
  const [restoreMsg, setRestoreMsg] = useState<string>('');

  const isSuperAdmin = currentUser?.role === 'SUPER_ADMIN';

  const handleCreateBackup = async () => {
    if (!currentUser) return;
    if (!backupPassword) {
      setBackupError('Password required');
      return;
    }
    setBackupStatus('creating');
    setBackupError('');
    // Frontend-side backup of localStorage data (always available).
    try {
      const localBackup = {
        wms_workers: JSON.parse(localStorage.getItem('wms_workers') || '[]'),
        wms_attendance: JSON.parse(localStorage.getItem('wms_attendance') || '[]'),
        wms_capturer_attendance: JSON.parse(localStorage.getItem('wms_capturer_attendance') || '[]'),
        wms_tasks: JSON.parse(localStorage.getItem('wms_tasks') || '[]'),
        wms_earnings: JSON.parse(localStorage.getItem('wms_earnings') || '[]'),
        wms_payments: JSON.parse(localStorage.getItem('wms_payments') || '[]'),
        wms_activity_logs: JSON.parse(localStorage.getItem('wms_activity_logs') || '[]'),
        wms_security_events: JSON.parse(localStorage.getItem('wms_security_events') || '[]'),
        wms_document_imports: JSON.parse(localStorage.getItem('wms_document_imports') || '[]'),
        wms_settings: JSON.parse(localStorage.getItem('wms_settings') || '{}'),
        wms_users: JSON.parse(localStorage.getItem('wms_users') || '[]'),
        wms_locations: JSON.parse(localStorage.getItem('wms_locations') || '[]'),
        backupDate: new Date().toISOString(),
      };
      setBackupData(localBackup);
    } catch { /* ignore */ }

    // Backend backup (authoritative DB snapshot) when configured.
    const res = await createBackup(currentUser.email, backupPassword);
    // password may be empty here; backend requires it. Prompt user? We'll require password for backup too.
    if (res.ok) {
      setBackupId(res.backupId);
      setBackupDate(res.createdAt);
      setBackupCounts(res.counts);
      setBackupStatus('created');
      if (res.data) setBackupData(res.data);
    } else {
      // If backend unavailable or password missing, still keep frontend backup as valid.
      if (res.code === 'UNAVAILABLE') {
        setBackupId('local-' + Date.now());
        setBackupDate(new Date().toISOString());
        setBackupStatus('created');
      } else {
        setBackupStatus('failed');
        setBackupError(res.code);
      }
    }
  };

  const handleDownloadBackup = () => {
    const payload = backupData || {};
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(payload, null, 2));
    const a = document.createElement('a');
    a.setAttribute('href', dataStr);
    a.setAttribute('download', `wms_backup_${backupId || 'local'}_${new Date().toISOString().split('T')[0]}.json`);
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleReset = async () => {
    if (!currentUser) return;
    if (phrase.trim() !== 'RESET OPERATIONAL DATA') {
      setResetError(t.systemResetInvalidPhrase || 'Phrase mismatch');
      return;
    }
    if (!confirmBackup) {
      setResetError(t.systemResetBackupRequired || 'Confirm backup');
      return;
    }
    if (!password) {
      setResetError(t.systemResetPasswordInvalid || 'Password required');
      return;
    }
    if (!backupId) {
      setResetError(t.systemResetBackupRequired || 'Create backup first');
      return;
    }
    setResetting(true);
    setResetError('');
    const res = await resetOperational(currentUser.email, password, backupId);
    if (res.ok) {
      // Clear frontend operational data.
      resetOperationalData();
      // Clear localStorage operational keys.
      ['wms_workers', 'wms_attendance', 'wms_capturer_attendance', 'wms_tasks', 'wms_earnings', 'wms_payments', 'wms_activity_logs', 'wms_security_events', 'wms_document_imports'].forEach((k) => {
        try { localStorage.setItem(k, JSON.stringify([])); } catch { /* ignore */ }
      });
      setResetResult(res);
      setShowConfirm(false);
      setPassword('');
      setPhrase('');
      setConfirmBackup(false);
    } else {
      setResetError(res.code);
    }
    setResetting(false);
  };

  const handleRestore = async () => {
    if (!currentUser || !backupId) return;
    setRestoring(true);
    setRestoreMsg('');
    const res = await restoreBackup(currentUser.email, password || '', backupId);
    if (res.ok) {
      setRestoreMsg('Restore completed successfully.');
    } else {
      setRestoreMsg(res.code || 'Restore failed');
    }
    setRestoring(false);
  };

  if (!isSuperAdmin) {
    return (
      <div className="max-w-2xl mx-auto p-6">
        <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl p-6 flex items-center space-x-3">
          <AlertTriangle className="w-6 h-6" />
          <span>{t.accessDeniedSystemReset}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-800 flex items-center space-x-2">
          <ShieldAlert className="w-6 h-6 text-rose-600" />
          <span>{t.systemResetTitle}</span>
        </h1>
        <p className="text-sm text-slate-700">{t.systemResetSubtitle}</p>
      </div>

      <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl p-4 flex items-start space-x-3">
        <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5" />
        <span className="text-sm font-medium">{t.systemResetWarning}</span>
      </div>

      {/* Backup Status Card */}
      <div className="bg-white rounded-3xl p-6 shadow-xs border border-slate-200 space-y-4">
        <h2 className="font-bold text-slate-800 flex items-center space-x-2">
          <Database className="w-5 h-5 text-blue-600" />
          <span>{t.backupStatus}</span>
        </h2>
        {backupStatus === 'idle' && <p className="text-sm text-slate-700">{t.backupNotCreated}</p>}
        {backupStatus === 'creating' && <p className="text-sm text-slate-700">{t.creatingBackup}</p>}
        {backupStatus === 'failed' && <p className="text-sm text-rose-600">{backupError}</p>}
        {backupStatus === 'created' && (
          <div className="space-y-2 text-sm">
            <p className="text-emerald-700 font-medium flex items-center space-x-2">
              <CheckCircle className="w-4 h-4" />
              <span>{t.backupCreated}</span>
            </p>
            {backupDate && <p className="text-slate-800">{t.backupDate}: {new Date(backupDate).toLocaleString()}</p>}
            {backupCounts && (
              <p className="text-slate-800">{t.backupRecords}: {Object.values(backupCounts).reduce((a, b) => a + b, 0)}</p>
            )}
            {backupId && <p className="text-xs text-slate-400">{t.backupReferenceLabel}: {backupId}</p>}
          </div>
        )}
        <div>
          <label className="block text-xs font-semibold text-slate-700 uppercase mb-1 flex items-center space-x-1">
            <Lock className="w-3.5 h-3.5" />
            <span>{t.resetPasswordLabel}</span>
          </label>
          <input
            type="password"
            value={backupPassword}
            onChange={(e) => setBackupPassword(e.target.value)}
            className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
            placeholder="••••••"
          />
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleCreateBackup}
            disabled={backupStatus === 'creating'}
            className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-5 py-2.5 rounded-xl font-semibold text-sm flex items-center space-x-2"
          >
            <Database className="w-4 h-4" />
            <span>{backupStatus === 'creating' ? t.creatingBackup : t.createBackup}</span>
          </button>
          {backupStatus === 'created' && (
            <button
              type="button"
              onClick={handleDownloadBackup}
              className="bg-slate-800 hover:bg-slate-900 text-white px-5 py-2.5 rounded-xl font-semibold text-sm flex items-center space-x-2"
            >
              <Download className="w-4 h-4" />
              <span>{t.downloadBackup}</span>
            </button>
          )}
        </div>
        {backupStatus === 'created' && (
          <div className="pt-2">
            <button
              type="button"
              onClick={handleRestore}
              disabled={restoring}
              className="text-sm text-blue-600 hover:underline flex items-center space-x-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{restoring ? t.restoring : t.restoreBackup}</span>
            </button>
            {restoreMsg && <p className="text-xs text-slate-700 mt-1">{restoreMsg}</p>}
          </div>
        )}
      </div>

      {/* Operational Reset Card */}
      <div className="bg-white rounded-3xl p-6 shadow-xs border border-rose-200 space-y-4">
        <h2 className="font-bold text-slate-800 flex items-center space-x-2">
          <Trash2 className="w-5 h-5 text-rose-600" />
          <span>{t.operationalResetTitle}</span>
        </h2>
        <p className="text-sm text-slate-800">{t.operationalResetDesc}</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="bg-rose-50 rounded-2xl p-4">
            <h3 className="text-xs font-bold text-rose-700 uppercase mb-2">{t.deletedCategories}</h3>
            <ul className="text-sm text-rose-800 space-y-1">
              <li>• {t.deletedWorkers}</li>
              <li>• {t.deletedAttendance}</li>
              <li>• {t.deletedPayments}</li>
              <li>• {t.deletedActivityLogs}</li>
            </ul>
          </div>
          <div className="bg-emerald-50 rounded-2xl p-4">
            <h3 className="text-xs font-bold text-emerald-700 uppercase mb-2">{t.preservedCategories}</h3>
            <ul className="text-sm text-emerald-800 space-y-1">
              <li>• {t.preservedAccounts}</li>
              <li>• {t.preservedLocations}</li>
              <li>• {t.preservedSettings}</li>
              <li>• {t.preservedCredentials}</li>
            </ul>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowConfirm(true)}
          disabled={backupStatus !== 'created'}
          className="bg-rose-600 hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed text-white px-6 py-3 rounded-xl font-semibold text-sm flex items-center space-x-2"
        >
          <Trash2 className="w-4 h-4" />
          <span>{t.executeReset}</span>
        </button>
        {backupStatus !== 'created' && (
          <p className="text-xs text-slate-700">{t.systemResetBackupRequired}</p>
        )}
      </div>

      {resetResult && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-3xl p-6 space-y-3">
          <h2 className="font-bold text-emerald-800 flex items-center space-x-2">
            <CheckCircle className="w-5 h-5" />
            <span>{t.resetSuccessTitle}</span>
          </h2>
          <p className="text-sm text-emerald-700">{t.resetSuccess}</p>
          <div className="text-sm text-slate-700 space-y-1">
            <p>{t.resetTypeLabel}: {resetResult.resetType}</p>
            <p>{t.resetDateLabel}: {new Date(resetResult.resetAt).toLocaleString()}</p>
            <p>{t.recordsDeletedLabel}: {Object.values(resetResult.deleted || {}).reduce((a: number, b: any) => a + (Number(b) || 0), 0)}</p>
            <p>{t.resetByLabel}: {resetResult.resetBy}</p>
            <p>{t.backupReferenceLabel}: {resetResult.backupId}</p>
          </div>
        </div>
      )}

      {/* Confirmation Dialog */}
      {showConfirm && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full space-y-4 shadow-2xl">
            <h2 className="text-xl font-bold text-rose-700 flex items-center space-x-2">
              <AlertTriangle className="w-6 h-6" />
              <span>{t.finalConfirm}</span>
            </h2>
            <p className="text-sm text-slate-800">{t.finalConfirmDesc}</p>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1 flex items-center space-x-1">
                  <Lock className="w-3.5 h-3.5" />
                  <span>{t.resetPasswordLabel}</span>
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  placeholder="••••••"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">{t.confirmationPhraseLabel}</label>
                <input
                  type="text"
                  value={phrase}
                  onChange={(e) => setPhrase(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono"
                  placeholder={t.confirmationPhrasePlaceholder}
                />
              </div>
              <label className="flex items-center space-x-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={confirmBackup}
                  onChange={(e) => setConfirmBackup(e.target.checked)}
                  className="rounded"
                />
                <span>{t.confirmBackupExists}</span>
              </label>
            </div>
            {resetError && <p className="text-sm text-rose-600">{resetError}</p>}
            <div className="flex justify-end space-x-3 pt-2">
              <button
                type="button"
                onClick={() => { setShowConfirm(false); setResetError(''); }}
                className="px-5 py-2.5 rounded-xl text-sm font-semibold text-slate-700 hover:bg-slate-100"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={handleReset}
                disabled={resetting}
                className="bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white px-5 py-2.5 rounded-xl text-sm font-semibold"
              >
                {resetting ? t.resetting : t.executeReset}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
