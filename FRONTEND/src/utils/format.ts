import type { Language, Translations } from "./translations";

/** BCP-47 locale per UI language. RWF is the reporting currency. */
export const LOCALES: Record<Language, string> = {
  en: "en-US",
  rw: "rw-RW",
  fr: "fr-FR",
};

export function localeOf(lang: Language): string {
  return LOCALES[lang] || LOCALES.en;
}

export function formatDate(lang: Language, value: string | Date | number | undefined | null): string {
  if (value === undefined || value === null || value === "") return "";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return new Intl.DateTimeFormat(localeOf(lang), { year: "numeric", month: "short", day: "numeric" }).format(d);
}

export function formatDateTime(lang: Language, value: string | Date | number | undefined | null): string {
  if (value === undefined || value === null || value === "") return "";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return new Intl.DateTimeFormat(localeOf(lang), {
    year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
  }).format(d);
}

export function formatTime(lang: Language, value: string | Date | number | undefined | null): string {
  if (value === undefined || value === null || value === "") return "";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return new Intl.DateTimeFormat(localeOf(lang), { hour: "2-digit", minute: "2-digit" }).format(d);
}

export function formatNumber(lang: Language, value: number | undefined | null): string {
  const n = Number(value ?? 0);
  return new Intl.NumberFormat(localeOf(lang)).format(Number.isFinite(n) ? n : 0);
}

export function formatCurrency(lang: Language, value: number | undefined | null): string {
  const n = Number(value ?? 0);
  return new Intl.NumberFormat(localeOf(lang), {
    style: "currency",
    currency: "RWF",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(n) ? n : 0);
}

/** Map domain enum values to localized labels (never render raw enum codes to users). */
export function statusLabel(t: Translations, status: string | undefined | null): string {
  switch ((status || "").toUpperCase()) {
    case "PRESENT": return t.present;
    case "ABSENT": return t.absent;
    case "ACTIVE": return t.active;
    case "INACTIVE": return t.inactive;
    case "PAID": return t.paid;
    case "UNPAID": return t.unpaid;
    case "PARTIALLY_PAID":
    case "PARTIAL": return t.pending;
    case "VERIFIED": return t.verified;
    case "PENDING": return t.pending;
    case "SUCCESS": return t.success;
    case "FAILURE":
    case "FAILED": return t.failedResults;
    case "ARCHIVED": return t.archived;
    default: return status ? String(status) : "—";
  }
}

/** Payment status is stored free-form in this app; normalize common variants safely. */
export function paymentStatusLabel(t: Translations, status: string | undefined | null): string {
  const s = (status || "").toUpperCase();
  if (s.includes("VERIF")) return t.paymentVerified;
  if (s === "PAID" || s.includes("FULL")) return t.paid;
  if (s.includes("PARTIAL")) return t.unpaid;
  if (s.includes("UNPAID") || s === "") return t.unpaid;
  if (s.includes("PENDING")) return t.pending;
  return statusLabel(t, status);
}

export function roleLabel(t: Translations, role: string | undefined | null): string {
  switch ((role || "").toUpperCase()) {
    case "SUPER_ADMIN": return t.roleSuperAdmin;
    case "ADMIN": return t.roleAdmin;
    case "CAPTURER": return t.roleCapturer;
    default: return role ? String(role).replace(/_/g, " ") : "—";
  }
}

/** Activity-log action codes (REGISTER_WORKER etc.) -> localized generic labels.
 *  Historical free-text descriptions are audit data and are shown as entered;
 *  this only localizes the action chip where a known pattern matches. */
export function actionLabel(t: Translations, action: string | undefined | null): string {
  const a = (action || "").toUpperCase();
  if (!a) return "—";
  if (a.includes("REGISTER") && a.includes("WORKER")) return `${t.registerWorker}`;
  if (a.includes("REGISTER") && a.includes("CAPTURER")) return t.registerCapturer;
  if (a.includes("REGISTER") && a.includes("ADMIN")) return t.registerAdmin;
  if (a.includes("ATTENDANCE")) return t.recordAttendance;
  if (a.includes("PAYMENT")) return t.payments;
  if (a.includes("LOGIN")) return t.signIn;
  if (a.includes("LOGOUT") || a.includes("SIGN_OUT")) return t.signOut;
  if (a.includes("SETTINGS")) return t.settings;
  if (a.includes("ARCHIVE") && !a.includes("UNARCHIVE")) return t.archive;
  if (a.includes("UNARCHIVE")) return t.unarchive;
  if (a.includes("DELETE") || a.includes("CLEAR")) return t.delete;
  if (a.includes("LOCATION")) return t.assignedLocation;
  if (a.includes("UPDATE") || a.includes("EDIT")) return t.edit;
  if (a.includes("CREATE")) return t.createLocation;
  if (a.includes("EXPORT") || a.includes("DOWNLOAD")) return t.download;
  if (a.includes("IMPORT") || a.includes("UPLOAD")) return t.upload;
  if (a.includes("SYNC")) return t.sync;
  if (a.includes("SECURITY") || a.includes("UNAUTHORIZED")) return t.security;
  if (a.includes("PROFILE") || a.includes("PASSWORD")) return t.profile;
  return a.replace(/_/g, " ");
}
