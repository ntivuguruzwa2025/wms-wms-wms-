import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from '../hooks/useTranslation';
import { Lock, Eye, EyeOff, ArrowRight, CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react';
import { confirmPasswordReset } from '../services/passwordReset';

export default function ResetPassword() {
  const { t, lang, setLanguage } = useTranslation();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError('');
    if (!token) {
      setError(t.resetTokenInvalid);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(t.passwordMismatch);
      return;
    }
    if (newPassword.length < 6) {
      setError(t.passwordTooShort);
      return;
    }
    setSubmitting(true);
    const result = await confirmPasswordReset(token, newPassword, confirmPassword);
    setSubmitting(false);
    if (result.ok) {
      setDone(true);
      setNewPassword('');
      setConfirmPassword('');
      return;
    }
    if (result.code === 'RESET_TOKEN_INVALID') setError(t.resetTokenInvalid);
    else if (result.code === 'PASSWORD_WEAK') setError(t.passwordTooShort);
    else if (result.code === 'PASSWORD_MISMATCH') setError(t.passwordMismatch);
    else setError(t.passwordRecoveryUnavailableGeneric);
  };

  const passwordField = (
    id: string,
    label: string,
    value: string,
    onChange: (v: string) => void,
    show: boolean,
    toggle: () => void,
    autoComplete: string,
  ) => (
    <div>
      <label htmlFor={id} className="block text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1.5">{label}</label>
      <div className="relative">
        <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
        <input
          id={id}
          type={show ? 'text' : 'password'}
          autoComplete={autoComplete}
          required
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full pl-10 pr-11 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 transition-colors"
        />
        <button
          type="button"
          onClick={toggle}
          aria-label={show ? t.hidePassword : t.showPassword}
          aria-pressed={show}
          className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 transition-colors"
        >
          {show ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-8 bg-gradient-to-br from-slate-100 via-blue-50 to-slate-100">
      <div className="bg-white rounded-3xl shadow-2xl shadow-blue-950/10 border border-slate-200 max-w-md w-full p-6 sm:p-8">
        <div className="flex items-center justify-end">
          <select
            value={lang}
            onChange={(e) => setLanguage(e.target.value as any)}
            aria-label={t.languageSelector}
            className="text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl px-2 py-2 hover:border-slate-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <option value="en">English</option>
            <option value="rw">Kinyarwanda</option>
            <option value="fr">Français</option>
          </select>
        </div>

        <h1 className="mt-6 text-2xl font-bold text-slate-900 tracking-tight">{t.resetPasswordTitle}</h1>
        <p className="mt-1.5 text-sm text-slate-500">{t.resetPasswordSubtitle}</p>

        {done ? (
          <div className="mt-6 space-y-4">
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold rounded-xl flex gap-2" role="status">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t.passwordResetSuccess}</span>
            </div>
            <Link
              to="/login"
              className="w-full bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-semibold py-3 rounded-xl shadow-lg shadow-blue-600/25 flex items-center justify-center space-x-2 text-sm transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            >
              <span>{t.backToLogin}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <>
            {!token && (
              <div className="mt-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold rounded-xl flex gap-2" role="alert">
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{t.resetTokenInvalid}</span>
              </div>
            )}
            {error && token && (
              <div className="mt-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold rounded-xl flex gap-2" role="alert">
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}
            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              {passwordField('reset-new-password', t.newPassword, newPassword, setNewPassword, showNew, () => setShowNew(!showNew), 'new-password')}
              {passwordField('reset-confirm-password', t.confirmNewPassword, confirmPassword, setConfirmPassword, showConfirm, () => setShowConfirm(!showConfirm), 'new-password')}
              <p className="text-[11px] text-slate-400">{t.passwordMinHint}</p>
              <button
                type="submit"
                disabled={submitting || !token}
                className="w-full bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-semibold py-3 rounded-xl shadow-lg shadow-blue-600/25 flex items-center justify-center space-x-2 text-sm transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:opacity-60"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : null}
                <span>{submitting ? t.resettingPassword : t.resetPassword}</span>
                {!submitting && <ArrowRight className="w-4 h-4" aria-hidden="true" />}
              </button>
            </form>
          </>
        )}

        <div className="mt-7 pt-5 border-t border-slate-100 text-center">
          <p className="text-xs text-slate-400">
            © {new Date().getFullYear()} {t.appTagline}. {t.allRightsReserved}
          </p>
        </div>
      </div>
    </div>
  );
}
