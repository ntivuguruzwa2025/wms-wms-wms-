import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useWMS } from '../context/WMSContext';
import { Settings as SettingsIcon, Shield, Save, CheckCircle, Database, Mail, Sparkles, Delete, Plus, XCircle } from 'lucide-react';
import { requestEmailChange } from '../services/emailChange';
import { useTranslation } from '../hooks/useTranslation';

export default function Settings() {
  const { currentUser } = useAuth();
  const { settings, updateSettings, workers, attendanceRecords, earnings, payments, capturerAttendanceRecords, tasks } = useWMS();
  const { t, setLanguage: applyLanguage } = useTranslation();

  const [appName, setAppName] = useState(settings.appName);
  const [organizationName, setOrganizationName] = useState(settings.organizationName);
  const [appIcon, setAppIcon] = useState<string | File | null>(settings.appIcon || null);
  const [defaultDailyRate, setDefaultDailyRate] = useState(settings.defaultDailyRate);
  const [paymentPeriodDays, setPaymentPeriodDays] = useState(settings.paymentPeriodDays || 15);
  const [theme, setTheme] = useState(settings.theme);
  const [language, setLanguage] = useState(settings.language || 'en');
  const [successMessage, setSuccessMessage] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [emailCurrentPassword, setEmailCurrentPassword] = useState('');
  const [emailChangeMessage, setEmailChangeMessage] = useState('');
  const [emailChangeError, setEmailChangeError] = useState('');
  const [sendingEmailChange, setSendingEmailChange] = useState(false);

  const isSuperAdmin = currentUser?.role === 'SUPER_ADMIN';

  const handleEmailChangeRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailChangeMessage('');
    setEmailChangeError('');
    if (!currentUser) return;
    setSendingEmailChange(true);
    const result = await requestEmailChange(currentUser.email, emailCurrentPassword, newEmail.trim());
    setSendingEmailChange(false);
    if (result.ok) {
      setEmailChangeMessage(result.message || 'A verification link has been sent to the new email address.');
      setNewEmail('');
      setEmailCurrentPassword('');
    } else {
      const code = result.code || 'UNAVAILABLE';
      setEmailChangeError(result.message || (code === 'PASSWORD_INCORRECT' ? 'Your current password is incorrect.' : code === 'FORBIDDEN' ? 'Only SUPER ADMIN can change email.' : 'Unable to request email change.'));
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) {
      alert(t.onlySuperAdminSettings);
      return;
    }
    updateSettings({
      appName,
      organizationName,
      defaultDailyRate: Number(defaultDailyRate),
      paymentPeriodDays: Number(paymentPeriodDays),
      theme,
      language
    });
    applyLanguage(language as any);
    setSuccessMessage(t.settingsSavedMsg);
    setTimeout(() => setSuccessMessage(''), 4000);
  };

  const handleBackupData = () => {
    const backup = {
      settings,
      workers,
      attendanceRecords,
      capturerAttendanceRecords,
      tasks,
      earnings,
      payments,
      backupDate: new Date().toISOString()
    };
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(backup, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `wms_database_backup_${new Date().toISOString().split('T')[0]}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">{t.settingsTitleFull}</h1>
        <p className="text-sm text-slate-700">{t.settingsSubtitleFull}</p>
      </div>

      {successMessage && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm rounded-2xl flex items-center space-x-2">
          <CheckCircle className="w-5 h-5 text-emerald-600 flex-shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      <div className="bg-white rounded-3xl p-6 shadow-xs border border-slate-200">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">{t.appNameLabel}</label>
              <input
                type="text"
                required
                disabled={!isSuperAdmin}
                value={appName}
                onChange={e => setAppName(e.target.value)}
                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">{t.organizationLabel}</label>
              <input
                type="text"
                required
                disabled={!isSuperAdmin}
                value={organizationName}
                onChange={e => setOrganizationName(e.target.value)}
                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">{t.defaultDailyRateLabel}</label>
              <input
                type="number"
                required
                disabled={!isSuperAdmin}
                value={defaultDailyRate}
                onChange={e => setDefaultDailyRate(Number(e.target.value))}
                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">{t.paymentPeriodDaysLabel}</label>
              <input
                type="number"
                required
                disabled={!isSuperAdmin}
                value={paymentPeriodDays}
                onChange={e => setPaymentPeriodDays(Number(e.target.value))}
                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">{t.themePreference}</label>
              <select
                value={theme}
                onChange={e => setTheme(e.target.value as any)}
                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800"
              >
                <option value="blue">{t.themeBlue}</option>
                <option value="dark">{t.themeDarkSlate}</option>
                <option value="green">{t.themeEmerald}</option>
                <option value="purple">{t.themeRoyalPurple}</option>
                <option value="light">{t.themeCleanLight}</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">{t.defaultLanguage}</label>
              <select
                value={language}
                onChange={e => setLanguage(e.target.value as any)}
                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800"
              >
                <option value="en">English</option>
                <option value="rw">Kinyarwanda</option>
                <option value="fr">Français</option>
              </select>
            </div>
          </div>

          <div className="pt-4 flex items-center justify-between border-t border-slate-100">
            {isSuperAdmin ? (
              <button
                type="submit"
                className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-xl font-semibold shadow-lg shadow-blue-600/30 text-sm flex items-center space-x-2"
              >
                <Save className="w-4 h-4" />
                <span>{t.saveSystemSettings}</span>
              </button>
            ) : (
              <p className="text-xs text-rose-600 font-medium">{t.settingsNoteSuperAdmin}</p>
            )}

            <button
              type="button"
              onClick={handleBackupData}
              className="bg-slate-800 hover:bg-slate-900 text-white px-5 py-3 rounded-xl font-semibold shadow-lg text-sm flex items-center space-x-2"
            >
              <Database className="w-4 h-4" />
              <span>{t.exportBackupJson}</span>
            </button>
          </div>
        </form>
      </div>

      {isSuperAdmin && (
        <div className="bg-white rounded-3xl p-6 shadow-xs border border-slate-200 space-y-4">
          <h2 className="font-bold text-slate-800 flex items-center space-x-2">
            <Mail className="w-5 h-5 text-blue-600" />
            <span>{t.myAccountProfileSettings}</span>
          </h2>
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">{t.currentEmail}</label>
            <input
              type="email"
              disabled
              value={currentUser?.email || ''}
              className="w-full p-3 bg-slate-100 border border-slate-200 rounded-xl text-sm text-slate-700 cursor-not-allowed"
            />
          </div>
          {emailChangeMessage && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm rounded-xl">{emailChangeMessage}</div>
          )}
          {emailChangeError && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-sm rounded-xl">{emailChangeError}</div>
          )}
          <form onSubmit={handleEmailChangeRequest} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">{t.newEmailAddress}</label>
              <input
                type="email"
                required
                value={newEmail}
                onChange={e => setNewEmail(e.target.value)}
                placeholder="newemail@example.com"
                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">{t.currentPassword}</label>
              <input
                type="password"
                required
                value={emailCurrentPassword}
                onChange={e => setEmailCurrentPassword(e.target.value)}
                placeholder={t.enterCurrentPassword}
                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={sendingEmailChange}
              className="bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white px-6 py-3 rounded-xl font-semibold shadow-lg shadow-blue-600/30 text-sm flex items-center space-x-2"
            >
              <Mail className="w-4 h-4" />
              <span>{sendingEmailChange ? 'Sending...' : 'Save and send verification'}</span>
            </button>
          </form>
          <p className="text-xs text-slate-700">{t.emailVerificationNote}</p>
        </div>
      )}
    </div>
  );
}