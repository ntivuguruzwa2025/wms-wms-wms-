import { useEffect } from "react";
import { useAuth } from "../context/AuthContext";
import { useWMS } from "../context/WMSContext";
import { getTranslations, interpolate, isLanguage, type Language, type Translations } from "../utils/translations";
import { formatCurrency, formatDate, formatDateTime, formatNumber, formatTime } from "../utils/format";

export const GUEST_LANG_KEY = "wms_lang";

function guestLanguage(): Language {
  try {
    const v = localStorage.getItem(GUEST_LANG_KEY);
    return isLanguage(v) ? v : "en";
  } catch {
    return "en";
  }
}

/**
 * Map stable error codes (backend API codes + frontend throw codes) to localized,
 * user-safe messages. Raw server/technical messages are NEVER shown to users:
 * unknown errors collapse to a localized generic message.
 */
export function localizeErrorMessage(t: Translations, err: unknown): string {
  const raw =
    typeof err === "string"
      ? err
      : err && typeof err === "object"
        ? String((err as { code?: unknown; message?: unknown }).code ?? (err as { message?: unknown }).message ?? "")
        : "";
  const code = raw.trim();
  const map: Record<string, string> = {
    UNAUTHENTICATED: t.apiErrorUnauthenticated,
    INVALID_CREDENTIALS: t.invalidCredentials,
    ACCOUNT_INACTIVE: t.apiErrorAccountInactive,
    RATE_LIMITED: t.apiErrorRateLimited,
    FORBIDDEN: t.apiErrorForbidden,
    FORBIDDEN_LOCATION_CHANGE: t.capturerCannotChangeLocation,
    FORBIDDEN_WORKER_ACCESS: t.apiErrorForbiddenWorker,
    VALIDATION: t.apiErrorValidation,
    PASSWORD_MISMATCH: t.passwordMismatch,
    LOCATION_REQUIRED: t.locationRequired,
    LOCATION_NOT_FOUND: t.locationNotFoundMsg,
    LOCATION_EXISTS: t.locationExists,
    LOCATION_IN_USE: t.locationInUseMsg,
    DUPLICATE: t.duplicateAccount,
    DUPLICATE_ACCOUNT: t.duplicateAccount,
    NOT_FOUND: t.apiErrorNotFound,
    INTERNAL: t.genericError,
    // Frontend guard throws (AuthContext/WMSContext) use these stable codes:
    CAPTURER_CANNOT_REGISTER: t.capturerCannotRegister,
    CAPTURER_CANNOT_CHANGE_LOCATION: t.capturerCannotChangeLocation,
    CAPTURER_EDIT_OWN_ONLY: t.capturerEditOwnOnly,
    INVALID_LOCATION: t.locationNotFoundMsg,
    LOCATION_NAME_REQUIRED: t.locationNameRequired,
    EMAIL_EXISTS: t.emailExists,
    NID_EXISTS: t.nidExists,
    ACCESS_DENIED_OWN: t.accessDeniedOwn,
    ONLY_ADMINS_DELETE: t.onlyAdminDeleteWorker,
    SELECTED_CAPTURER_MISSING: t.selectedCapturerMissing,
    SELECTED_USER_NOT_CAPTURER: t.selectedUserNotCapturer,
    INVALID_NID: t.errorInvalidNid,
    INVALID_PHONE: t.errorInvalidPhone,
    DUPLICATE_WORKER: t.errorDuplicateWorker,
    UNAUTHORIZED_PAYMENT: t.unauthorizedPayment,
  };
  if (map[code]) return map[code];
  // Unknown: never leak technical text.
  return t.genericError;
}

export const useTranslation = () => {
  const { currentUser, updateUserCredentials } = useAuth();
  const { settings, updateSettings } = useWMS();

  // Effective language: signed-in user's saved preference wins (restored after
  // logout/login and after refresh), then the global setting, then the guest
  // choice made while logged out, then English.
  const lang: Language =
    (currentUser?.preferredLanguage && isLanguage(currentUser.preferredLanguage) ? currentUser.preferredLanguage : null) ??
    (settings.language && isLanguage(settings.language) ? settings.language : null) ??
    guestLanguage();

  const t = getTranslations(lang);

  // Keep <html lang> and the PWA manifest in the selected language.
  useEffect(() => {
    try {
      document.documentElement.lang = lang;
      const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
      if (link) link.href = lang === "en" ? "/manifest.json" : `/manifest-${lang}.json`;
    } catch {
      /* non-browser environment */
    }
  }, [lang]);

  /** Switch language immediately; persist per-user (if signed in), globally, and for guests. */
  const setLanguage = (next: Language) => {
    try {
      localStorage.setItem(GUEST_LANG_KEY, next);
    } catch {
      /* storage unavailable */
    }
    updateSettings({ language: next });
    if (currentUser) {
      updateUserCredentials(currentUser.uid, { preferredLanguage: next }).catch(() => {
        /* preference is best-effort; global setting above already applied */
      });
    }
  };

  const tr = (template: string, params: Record<string, string | number>) => interpolate(template, params);
  const localizeError = (err: unknown) => localizeErrorMessage(t, err);
  const fmtDate = (v: string | Date | number | undefined | null) => formatDate(lang, v);
  const fmtDateTime = (v: string | Date | number | undefined | null) => formatDateTime(lang, v);
  const fmtTime = (v: string | Date | number | undefined | null) => formatTime(lang, v);
  const fmtNumber = (v: number | undefined | null) => formatNumber(lang, v);
  const fmtCurrency = (v: number | undefined | null) => formatCurrency(lang, v);

  return { t, lang, setLanguage, tr, localizeError, fmtDate, fmtDateTime, fmtTime, fmtNumber, fmtCurrency };
};

export type { Language };
