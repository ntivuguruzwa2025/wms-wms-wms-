import React, { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useWMS } from '../context/WMSContext';
import { useTranslation } from '../hooks/useTranslation';
import { Link } from 'react-router-dom';
import { Award, Lock, User, Eye, EyeOff, ArrowRight, Home, Users, CalendarCheck, DollarSign, FileText, Shield } from 'lucide-react';

// Only ever redirect to an in-app absolute path: "//evil.example" and full URLs
// are not accepted, so the login page cannot be used as an open redirect.
function safeInternalPath(path: unknown): string | null {
  if (typeof path !== 'string') return null;
  if (!path.startsWith('/') || path.startsWith('//')) return null;
  if (path === '/login' || path === '/landing' || path === '/') return null;
  return path;
}

export default function Login() {
  const { login } = useAuth();
  const { logSecurityEvent } = useWMS();
  const { t, lang, setLanguage, tr } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  // Where an unauthenticated deep link was headed; RoleRoute still blocks
  // routes the signed-in role may not open and sends them to their dashboard.
  const intendedPath = safeInternalPath((location.state as { from?: string } | null)?.from);

  const [email, setEmail] = useState('');
  const [selectedRole, setSelectedRole] = useState<'SUPER_ADMIN' | 'ADMIN' | 'CAPTURER'>('ADMIN');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  // Set when the page was reloaded: the previous session was terminated and the
  // user has to sign in again. Shown once, then cleared.
  const [sessionEnded, setSessionEnded] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem('wms_session_ended') === '1') {
        sessionStorage.removeItem('wms_session_ended');
        setSessionEnded(true);
      }
    } catch { /* storage unavailable */ }
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!password) {
      setError(t.enterPasswordMsg);
      return;
    }

    // The account record is authoritative for the actual role; the dropdown
    // selection must match it, but it never elevates permissions.
    const success = login(email, selectedRole);
    if (success) {
      navigate(intendedPath || '/dashboard', { replace: true });
    } else {
      setError(t.invalidCredentials);
      logSecurityEvent('FAILED_LOGIN', tr(t.failedLoginLogMsg, { email }));
    }
  };

  const highlights = [
    { icon: Users, title: t.workers, desc: t.featureWorkersDesc },
    { icon: CalendarCheck, title: t.attendance, desc: t.featureAttendanceDesc },
    { icon: DollarSign, title: t.payments, desc: t.featurePaymentsDesc },
    { icon: FileText, title: t.reports, desc: t.featureReportsDesc },
  ];

  return (
    <div className="min-h-screen flex bg-slate-100">
      {/* Left brand panel (desktop / tablet landscape) */}
      <aside className="hidden lg:flex lg:w-[46%] xl:w-[42%] shrink-0 relative overflow-hidden bg-gradient-to-br from-[#081a3a] via-[#0b2653] to-[#123a75] text-white flex-col">
        <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-blue-500/15 pointer-events-none" aria-hidden="true" />
        <div className="absolute -bottom-32 -left-20 w-96 h-96 rounded-full bg-blue-400/10 pointer-events-none" aria-hidden="true" />
        <div className="relative flex flex-col flex-1 p-10 xl:p-14 min-h-0 overflow-y-auto">
          <div className="flex items-center gap-3">
            <span className="bg-blue-600 text-white p-2.5 rounded-xl shadow-lg shadow-blue-900/40">
              <Award className="w-6 h-6" aria-hidden="true" />
            </span>
            <div className="leading-tight">
              <p className="font-bold text-xl tracking-tight">WMS</p>
              <p className="text-xs text-blue-200">{t.appTagline}</p>
            </div>
          </div>

          <h2 className="mt-10 text-3xl xl:text-4xl font-bold leading-tight tracking-tight">{t.appTagline}</h2>
          <p className="mt-3 text-blue-300 font-semibold tracking-wide">{t.taglineEsr}</p>

          <img
            src="/Workers Management System Shield Logo.png"
            alt={t.appTagline}
            className="mt-8 w-full rounded-3xl shadow-2xl shadow-blue-950/50 border border-white/15 object-cover"
          />

          <div className="mt-8 grid grid-cols-2 gap-3">
            {highlights.map((h) => {
              const Icon = h.icon;
              return (
                <div key={h.title} className="flex items-start gap-3 rounded-2xl bg-white/10 border border-white/10 p-3.5 backdrop-blur-sm">
                  <span className="shrink-0 bg-blue-500/25 text-blue-200 p-2 rounded-lg">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold leading-snug">{h.title}</span>
                    <span className="block text-xs text-blue-200 leading-snug mt-0.5">{h.desc}</span>
                  </span>
                </div>
              );
            })}
          </div>

          <div className="mt-auto pt-10 flex items-center gap-2 text-sm text-blue-200">
            <Shield className="w-4 h-4 shrink-0 text-emerald-300" aria-hidden="true" />
            <span>{t.featureSecurityDesc}</span>
          </div>
        </div>
      </aside>

      {/* Right form panel */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-8 bg-gradient-to-br from-slate-100 via-blue-50 to-slate-100">
        <div className="bg-white rounded-3xl shadow-2xl shadow-blue-950/10 border border-slate-200 max-w-md w-full p-6 sm:p-8">
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 hover:text-blue-700 bg-white hover:bg-blue-50 border border-slate-300 hover:border-blue-300 rounded-xl px-3 py-2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 active:bg-slate-100"
            >
              <Home className="w-4 h-4" aria-hidden="true" />
              <span>{t.backToHome}</span>
            </button>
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

          {/* Mobile brand (left panel is hidden below lg) */}
          <div className="mt-6 flex items-center gap-3 lg:hidden">
            <span className="bg-blue-600 text-white p-2 rounded-xl shadow-md shadow-blue-600/30">
              <Award className="w-5 h-5" aria-hidden="true" />
            </span>
            <div className="leading-tight">
              <p className="font-bold text-slate-900">WMS</p>
              <p className="text-[11px] text-slate-500">{t.appTagline}</p>
            </div>
          </div>

          <h1 className="mt-6 text-2xl font-bold text-slate-900 tracking-tight">{t.welcomeBack}</h1>
          <p className="mt-1.5 text-sm text-slate-500">{t.signInSubtitle}</p>

          {sessionEnded && !error && (
            <div className="mt-4 p-3 bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold rounded-xl" role="status">
              {t.sessionEndedNotice}
            </div>
          )}

          {error && (
            <div className="mt-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold rounded-xl" role="alert">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="login-role" className="block text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1.5">{t.selectRole}</label>
              <select
                id="login-role"
                value={selectedRole}
                onChange={(e) => setSelectedRole(e.target.value as 'SUPER_ADMIN' | 'ADMIN' | 'CAPTURER')}
                className="w-full px-3.5 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 font-semibold focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 transition-colors"
              >
                <option value="SUPER_ADMIN">{t.roleSuperAdmin}</option>
                <option value="ADMIN">{t.roleAdmin}</option>
                <option value="CAPTURER">{t.roleCapturer}</option>
              </select>
            </div>
            <div>
              <label htmlFor="login-email" className="block text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1.5">{t.username}</label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t.enterUsernamePh}
                  className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 transition-colors"
                />
              </div>
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700 uppercase tracking-wide mb-1.5">{t.password}</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t.enterPasswordPh}
                  className="w-full pl-10 pr-11 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? t.hidePassword : t.showPassword}
                  aria-pressed={showPassword}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 transition-colors"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                </button>
              </div>
              <div className="flex justify-end mt-1.5">
                <Link to="/forgot-password" className="text-xs font-semibold text-blue-700 hover:text-blue-900 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded">
                  {t.forgotPassword}
                </Link>
              </div>
            </div>

            <button
              type="submit"
              className="w-full bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-semibold py-3 rounded-xl shadow-lg shadow-blue-600/25 flex items-center justify-center space-x-2 text-sm transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            >
              <span>{t.signIn}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>

          <div className="mt-7 pt-5 border-t border-slate-100 text-center">
            <p className="text-xs text-slate-400">
              © {new Date().getFullYear()} {t.appTagline}. {t.allRightsReserved}
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
