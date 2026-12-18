import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useWMS } from '../context/WMSContext';
import { CheckCircle, AlertCircle, Camera } from 'lucide-react';
import PasswordStrengthIndicator from '../components/PasswordStrengthIndicator';
import { useTranslation } from '../hooks/useTranslation';
import { roleLabel } from '../utils/format';

export default function Profile() {
  const { currentUser, updateProfile, changePassword } = useAuth();
  const { logActivity } = useWMS();
  const { t, localizeError } = useTranslation();

  const [fullName, setFullName] = useState(currentUser?.fullName || '');
  const [phoneNumber, setPhoneNumber] = useState(currentUser?.phoneNumber || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [savingPassword, setSavingPassword] = useState(false);

  if (!currentUser) return null;

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    await updateProfile({ fullName, phoneNumber });
    logActivity('UPDATE_PROFILE', 'Updated personal profile information', undefined, 'SUCCESS');
    setFeedback({ type: 'success', text: t.profileSavedMsg });
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!currentPassword || !newPassword) {
      setFeedback({ type: 'error', text: t.fillBothPasswordsMsg });
      return;
    }
    if (newPassword.length < 6) {
      setFeedback({ type: 'error', text: t.newPasswordTooShortMsg });
      return;
    }
    setSavingPassword(true);
    try {
      const result = await changePassword(currentPassword, newPassword);
      if (!result.ok) {
        setFeedback({ type: 'error', text: result.message ? localizeError(result.message) : t.unableUpdatePasswordMsg });
        return;
      }
      logActivity('CHANGE_PASSWORD', 'Changed account password', undefined, 'SUCCESS');
      setCurrentPassword('');
      setNewPassword('');
      setFeedback({ type: 'success', text: t.passwordChangedMsg });
    } finally {
      setSavingPassword(false);
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = async () => {
        const base64String = reader.result as string;
        await updateProfile({ profilePhoto: base64String });
        logActivity('UPDATE_PROFILE_PHOTO', 'Uploaded new profile picture', undefined, 'SUCCESS');
        setFeedback({ type: 'success', text: t.profilePictureUpdatedMsg });
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-800 dark:text-white">{t.profile}</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {t.profileSubtitleDetailed}
        </p>
      </div>

      {feedback && (
        <div
          role="status"
          className={`flex items-center gap-3 p-4 rounded-2xl border text-sm font-medium ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle className="w-5 h-5 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white rounded-3xl p-6 shadow-xs border border-slate-200 text-center flex flex-col items-center h-fit">
          <div className="relative mb-4">
            {currentUser.profilePhoto ? (
              <img
                src={currentUser.profilePhoto}
                alt={currentUser.fullName}
                className="w-24 h-24 rounded-full object-cover shadow-lg border-2 border-blue-600"
              />
            ) : (
              <div className="w-24 h-24 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-3xl uppercase shadow-lg shadow-blue-600/30">
                {currentUser.fullName.charAt(0)}
              </div>
            )}
            <label
              htmlFor="profile-photo-upload"
              className="absolute bottom-0 right-0 bg-blue-600 hover:bg-blue-700 text-white p-2 rounded-full cursor-pointer shadow-md transition-all"
              title={t.uploadProfilePictureTitle}
            >
              <Camera className="w-4 h-4" />
              <input
                id="profile-photo-upload"
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                className="hidden"
              />
            </label>
          </div>

          <h3 className="font-bold text-lg text-slate-800">{currentUser.fullName}</h3>
          <p className="text-xs text-slate-500">{currentUser.email}</p>
          <span className="mt-3 px-3 py-1 bg-blue-100 text-blue-700 rounded-full text-xs font-bold uppercase">
            {roleLabel(t, currentUser.role)}
          </span>
          {currentUser.role === 'CAPTURER' && (
            <p className="mt-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-100 rounded-full px-2.5 py-1 inline-block">
              {currentUser.assignedLocationName || currentUser.assignedLocation || '—'}
            </p>
          )}
        </div>

        <div className="md:col-span-2 bg-white rounded-3xl p-6 shadow-xs border border-slate-200 space-y-6">
          <div>
            <h3 className="text-lg font-bold text-slate-800 mb-4">{t.editProfileInfo}</h3>
            <form onSubmit={handleUpdate} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">{t.fullName}</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={e => setFullName(e.target.value)}
                  placeholder={t.enterFullNamePh}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">{t.phone}</label>
                <input
                  type="text"
                  required
                  value={phoneNumber}
                  onChange={e => setPhoneNumber(e.target.value)}
                  placeholder="078xxxxxxx"
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">{t.emailReadOnly}</label>
                <input
                  type="email"
                  disabled
                  value={currentUser.email}
                  className="w-full p-3 bg-slate-100 border border-slate-200 rounded-xl text-sm text-slate-500 cursor-not-allowed"
                />
              </div>
              <button
                type="submit"
                className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2.5 rounded-xl font-semibold shadow-lg shadow-blue-600/30 text-sm"
              >{t.saveChanges}</button>
            </form>
          </div>

          <div className="border-t border-slate-100 pt-6">
            <h3 className="text-lg font-bold text-slate-800 mb-4">{t.changePasswordTitle}</h3>
            <form onSubmit={handlePasswordChange} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">{t.currentPassword}</label>
                <input
                  type="text"
                  required
                  value={currentPassword}
                  onChange={e => setCurrentPassword(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900"
                  placeholder={t.enterCurrentPasswordPh}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">{t.newPassword}</label>
                <input
                  type="text"
                  required
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900"
                  placeholder={t.enterNewPasswordPh}
                />
                <PasswordStrengthIndicator password={newPassword} />
              </div>
              <button
                type="submit"
                disabled={savingPassword}
                className="bg-slate-800 hover:bg-slate-900 disabled:opacity-60 text-white px-6 py-2.5 rounded-xl font-semibold shadow-lg shadow-slate-800/30 text-sm"
              >
                {savingPassword ? t.updatingMsg : t.updatePasswordBtn}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
