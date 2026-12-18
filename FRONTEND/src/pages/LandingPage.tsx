import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Award, Users, UserCheck, CalendarCheck, DollarSign, FileText, Shield, Wifi, Mail, Phone, ArrowRight, CheckCircle2, User } from 'lucide-react';
import { useTranslation } from '../hooks/useTranslation';

// Developer details displayed in the Home Page footer only (exact values).
const DEVELOPER_NAME = 'NTIVUGURUZWA ELIE';
const DEVELOPER_EMAIL = 'nileoelie7@gmail.com';
const DEVELOPER_PHONE = '0794932671';

export default function LandingPage() {
  const navigate = useNavigate();
  const { t, lang, setLanguage } = useTranslation();
  const goLogin = () => navigate('/login');

  const primaryFeatures = [
    { icon: Users, title: t.workers, desc: t.featureWorkersDesc },
    { icon: CalendarCheck, title: t.attendance, desc: t.featureAttendanceDesc },
    { icon: DollarSign, title: t.payments, desc: t.featurePaymentsDesc },
    { icon: FileText, title: t.reports, desc: t.featureReportsDesc },
  ];

  const moreFeatures = [
    { icon: UserCheck, title: t.capturers, desc: t.featureCapturersDesc },
    { icon: Shield, title: t.featureSecurityTitle, desc: t.featureSecurityDesc },
    { icon: Wifi, title: t.featureOfflineTitle, desc: t.featureOfflineDesc },
  ];

  const steps = [t.step1, t.step2, t.step3, t.step4, t.step5];

  const navLinks = [
    { href: '#home', label: t.home },
    { href: '#about', label: t.about },
    { href: '#features', label: t.features },
    { href: '#how', label: t.howItWorks },
    { href: '#contact', label: t.contact },
  ];

  const sectionLabel = 'text-xs font-semibold uppercase tracking-[0.14em] text-blue-700';

  return (
    <div className="min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)] overflow-x-hidden">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-[var(--bg-card)]/95 backdrop-blur border-b border-[var(--border-color)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <a href="#home" className="flex items-center gap-2.5 group shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-xl">
            <span className="bg-blue-600 text-white p-2 rounded-xl group-hover:bg-blue-700 transition-colors shadow-sm">
              <Award className="w-5 h-5" aria-hidden="true" />
            </span>
            <span className="leading-tight">
              <span className="block font-bold text-lg tracking-tight">WMS</span>
              <span className="hidden sm:block text-[11px] text-[var(--text-secondary)] leading-none">{t.appTagline}</span>
            </span>
          </a>

          <nav className="hidden lg:flex items-center gap-1" aria-label={t.navigation}>
            {navLinks.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="px-3 py-2 rounded-lg text-sm font-medium text-[var(--text-secondary)] hover:text-blue-700 hover:bg-blue-50 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <select
              value={lang}
              onChange={(e) => setLanguage(e.target.value as any)}
              aria-label={t.languageSelector}
              className="text-xs font-semibold bg-[var(--bg-primary)] text-[var(--text-primary)] border border-[var(--border-color)] rounded-lg px-2 py-2 hover:border-slate-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <option value="en">English</option>
              <option value="rw">Kinyarwanda</option>
              <option value="fr">Français</option>
            </select>
            <button
              onClick={goLogin}
              className="bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-semibold px-4 py-2 rounded-xl text-sm shadow-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            >
              {t.login}
            </button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section id="home" className="scroll-mt-16 relative overflow-hidden bg-gradient-to-br from-[#081a3a] via-[#0b2653] to-[#123a75] text-white">
        <div className="absolute -top-32 -right-32 w-96 h-96 rounded-full bg-blue-500/15 pointer-events-none" aria-hidden="true" />
        <div className="absolute -bottom-40 -left-24 w-96 h-96 rounded-full bg-blue-400/10 pointer-events-none" aria-hidden="true" />
        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20 lg:py-24 grid lg:grid-cols-2 gap-12 items-center">
          <div>
            <span className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-blue-300 bg-blue-500/10 border border-blue-400/30 rounded-full px-3 py-1.5">
              <Shield className="w-3.5 h-3.5" aria-hidden="true" />
              {t.featureSecurityTitle}
            </span>
            <h1 className="mt-6 text-4xl sm:text-5xl font-bold leading-[1.1] tracking-tight">
              {t.appTagline}
            </h1>
            <p className="mt-5 text-base sm:text-lg text-slate-300 max-w-xl leading-relaxed">
              {t.welcomeSubtitle}
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                onClick={goLogin}
                className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-semibold px-6 py-3 rounded-xl shadow-lg shadow-blue-950/30 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0b2653]"
              >
                {t.getStarted}
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                onClick={goLogin}
                className="inline-flex items-center gap-2 border border-white/25 hover:bg-white/10 active:bg-white/15 text-white font-semibold px-6 py-3 rounded-xl transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              >
                {t.login}
              </button>
            </div>
            <ul className="mt-10 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-300">
              {[t.featureSecurityTitle, t.featureOfflineTitle, t.attendance].map((item) => (
                <li key={item} className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="relative max-w-xl w-full mx-auto lg:mx-0">
            <img
              src="/Workers Management System Shield Logo.png"
              alt={t.appTagline}
              className="w-full rounded-3xl shadow-2xl shadow-blue-950/50 border border-white/15 object-cover"
            />
            <div className="absolute -bottom-4 left-4 sm:left-6 flex items-center gap-3 bg-white text-slate-800 rounded-2xl shadow-xl px-4 py-3">
              <span className="bg-blue-600/10 text-blue-700 p-2 rounded-xl">
                <CalendarCheck className="w-5 h-5" aria-hidden="true" />
              </span>
              <span className="leading-tight">
                <span className="block text-sm font-bold">{t.attendance}</span>
                <span className="block text-xs text-slate-500">{t.presentToday}</span>
              </span>
            </div>
            <div className="absolute -top-4 right-4 sm:right-6 flex items-center gap-3 bg-white text-slate-800 rounded-2xl shadow-xl px-4 py-3">
              <span className="bg-emerald-500/10 text-emerald-600 p-2 rounded-xl">
                <DollarSign className="w-5 h-5" aria-hidden="true" />
              </span>
              <span className="leading-tight">
                <span className="block text-sm font-bold">{t.payments}</span>
                <span className="block text-xs text-slate-500">{t.paymentStatus}</span>
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* About */}
      <section id="about" className="scroll-mt-16 py-16 sm:py-20 px-4 sm:px-6">
        <div className="max-w-3xl mx-auto text-center">
          <p className={sectionLabel}>{t.about}</p>
          <h2 className="mt-3 text-2xl sm:text-3xl font-bold tracking-tight">{t.aboutWms}</h2>
          <p className="mt-4 text-[var(--text-secondary)] leading-relaxed">{t.aboutText}</p>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="scroll-mt-16 py-16 sm:py-20 px-4 sm:px-6 bg-[var(--bg-card)] border-y border-[var(--border-color)]">
        <div className="max-w-6xl mx-auto">
          <div className="max-w-2xl">
            <p className={sectionLabel}>{t.features}</p>
            <h2 className="mt-3 text-2xl sm:text-3xl font-bold tracking-tight">{t.features}</h2>
          </div>

          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {primaryFeatures.map((f) => {
              const Icon = f.icon;
              return (
                <div
                  key={f.title}
                  className="p-6 rounded-3xl border border-[var(--border-color)] bg-[var(--bg-primary)] shadow-sm hover:border-blue-300 hover:shadow-md hover:-translate-y-0.5 transition-all"
                >
                  <div className="w-12 h-12 bg-blue-600 text-white rounded-2xl flex items-center justify-center mb-4 shadow-md shadow-blue-600/20">
                    <Icon className="w-6 h-6" aria-hidden="true" />
                  </div>
                  <h3 className="font-semibold text-base mb-1.5">{f.title}</h3>
                  <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{f.desc}</p>
                </div>
              );
            })}
          </div>

          <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-5">
            {moreFeatures.map((f) => {
              const Icon = f.icon;
              return (
                <div
                  key={f.title}
                  className="p-5 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-primary)] hover:border-blue-300 hover:shadow-sm transition-all flex items-start gap-4"
                >
                  <span className="shrink-0 w-11 h-11 bg-blue-600/10 text-blue-700 rounded-xl flex items-center justify-center">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <span>
                    <span className="block font-semibold text-sm mb-1">{f.title}</span>
                    <span className="block text-sm text-[var(--text-secondary)] leading-relaxed">{f.desc}</span>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="scroll-mt-16 py-16 sm:py-20 px-4 sm:px-6">
        <div className="max-w-4xl mx-auto">
          <div className="text-center">
            <p className={sectionLabel}>{t.howItWorks}</p>
            <h2 className="mt-3 text-2xl sm:text-3xl font-bold tracking-tight">{t.howItWorks}</h2>
          </div>
          <ol className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-4">
            {steps.map((s, i) => (
              <li
                key={i}
                className="flex items-start gap-4 p-5 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-color)] shadow-sm"
              >
                <span className="w-8 h-8 shrink-0 bg-blue-600 text-white rounded-full flex items-center justify-center text-sm font-bold">
                  {i + 1}
                </span>
                <span className="text-sm leading-relaxed text-[var(--text-secondary)]">{s}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Footer with Developer Information */}
      <footer id="contact" className="scroll-mt-16 bg-slate-950 text-slate-300">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-14 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10 text-sm">
          <div>
            <div className="flex items-center gap-2.5 mb-3">
              <span className="bg-blue-600 text-white p-2 rounded-xl">
                <Award className="w-5 h-5" aria-hidden="true" />
              </span>
              <span className="leading-tight">
                <span className="block font-bold text-white text-base">WMS</span>
                <span className="block text-[11px] text-slate-400">{t.appTagline}</span>
              </span>
            </div>
            <p className="text-slate-400 leading-relaxed">{t.smartReliableTagline}</p>
            <p className="mt-2 text-blue-300 font-semibold">{t.taglineEsr}</p>
          </div>

          <div>
            <h3 className="font-semibold text-white mb-3">{t.navigation}</h3>
            <ul className="space-y-2">
              {navLinks.map((item) => (
                <li key={item.href}>
                  <a href={item.href} className="text-slate-400 hover:text-white transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded">
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="font-semibold text-white mb-3">{t.features}</h3>
            <ul className="space-y-2">
              {primaryFeatures.map((f) => (
                <li key={f.title}>
                  <a href="#features" className="text-slate-400 hover:text-white transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded">
                    {f.title}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="font-semibold text-white mb-3">{t.developerInformation}</h3>
            <ul className="space-y-3">
              <li>
                <span className="block text-[11px] uppercase tracking-wide text-slate-500">{t.fullName}</span>
                <span className="mt-0.5 flex items-center gap-2 font-semibold text-white break-words">
                  <User className="w-4 h-4 shrink-0 text-blue-400" aria-hidden="true" />
                  {DEVELOPER_NAME}
                </span>
              </li>
              <li>
                <span className="block text-[11px] uppercase tracking-wide text-slate-500">{t.email}</span>
                <a
                  href={`mailto:${DEVELOPER_EMAIL}`}
                  className="mt-0.5 inline-flex items-center gap-2 text-slate-300 hover:text-white transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded break-all"
                >
                  <Mail className="w-4 h-4 shrink-0 text-blue-400" aria-hidden="true" />
                  {DEVELOPER_EMAIL}
                </a>
              </li>
              <li>
                <span className="block text-[11px] uppercase tracking-wide text-slate-500">{t.phone}</span>
                <a
                  href={`tel:${DEVELOPER_PHONE}`}
                  className="mt-0.5 inline-flex items-center gap-2 text-slate-300 hover:text-white transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
                >
                  <Phone className="w-4 h-4 shrink-0 text-blue-400" aria-hidden="true" />
                  {DEVELOPER_PHONE}
                </a>
              </li>
            </ul>
          </div>
        </div>
        <div className="border-t border-slate-800">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 text-center text-xs text-slate-500">
            © {new Date().getFullYear()} {t.appTagline}. {t.allRightsReserved}
          </div>
        </div>
      </footer>
    </div>
  );
}
