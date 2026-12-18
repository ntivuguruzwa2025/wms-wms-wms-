import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from '../hooks/useTranslation';
import { Mail, ArrowRight, ArrowLeft, CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react';
import { requestPasswordReset } from '../services/passwordReset';

export default function ForgotPassword() {
  const { t, lang, setLanguage } = useTranslation();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [denied, setDenied] = useState(false);
  const [unavailable, setUnavailable] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setSent(false);
    setDenied(false);
    setUnavailable(false);
    // The backend alone decides eligibility (database role lookup). Its
    // responses are neutral: an unknown address and an eligible administrator
    // look identical here, and only CAPTURER accounts get the denial message.
    const result = await requestPasswordReset(email.trim());
    setSubmitting(false);
    if (result.ok) {
      setSent(true);
    } else if (result.code === 'PASSWORD_RESET_UNAVAILABLE') {
      setDenied(true);
    } else {
      setUnavailable(true);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-8 bg-gradient-to-br from-slate-100 via-blue-50 to-slate-100">
      <div className="bg-white rounded-3xl shadow-2xl shadow-blue-950/10 border border-slate-200 max-w-md w-full p-6 sm:p-8">
        <div className="flex items-center justify-between gap-3">
          <Link
            to="/login"
            className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 hover:text-blue-700 bg-white hover:bg-blue-50 border border-slate-300 hover:border-blue-300 rounded-xl px-3 py-2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 active:bg-slate-100"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>{t.backToLogin}</span>
          </Link>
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

        <h1 className="mt-6 text-2xl font-bold text-slate-900 tracking-tight">{t.forgotPasswordTitle}</h1>
        <p className="mt-1.5 text-sm text-slate-500">{t.forgotPasswordSubtitle}</p>

        {sent && (
          <div className="mt-4 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold rounded-xl flex gap-2" role="status">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t.passwordResetEmailSent}</span>
          </div>
        )}
        {denied && (
          <div className="mt-4 p-3 bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold rounded-xl flex gap-2" role="alert">
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t.passwordRecoveryUnavailable}</span>
          </div>
        )}
        {unavailable && (
          <div className="mt-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold rounded-xl flex gap-2" role="alert">
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t.passwordRecoveryUnavailableGeneric}</span>
          </div>
        )}

        {!sent && (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="forgot-email" className="block text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1.5">{t.registeredEmail}</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                <input
                  id="forgot-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t.enterRegisteredEmailPh}
                  className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 transition-colors"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-semibold py-3 rounded-xl shadow-lg shadow-blue-600/25 flex items-center justify-center space-x-2 text-sm transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:opacity-60"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : null}
              <span>{submitting ? t.sendingResetLink : t.sendResetLink}</span>
              {!submitting && <ArrowRight className="w-4 h-4" aria-hidden="true" />}
            </button>
          </form>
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
