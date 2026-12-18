import { enTranslations, type Translations } from "./en";
import { rwTranslations } from "./rw";
import { frTranslations } from "./fr";

export type Language = "en" | "rw" | "fr";
export type { TranslationKey, Translations } from "./en";
export { enTranslations, rwTranslations, frTranslations };

export const SUPPORTED_LANGUAGES: Language[] = ["en", "rw", "fr"];

export const translations: Record<Language, Partial<Translations>> = {
  en: enTranslations,
  rw: rwTranslations,
  fr: frTranslations,
};

/** Runtime English fallback: overlay the selected locale on the English catalog. */
export function getTranslations(lang: Language | undefined | null): Translations {
  const l: Language = lang && lang !== "en" && translations[lang] ? lang : "en";
  return { ...enTranslations, ...translations[l] };
}

export function isLanguage(v: unknown): v is Language {
  return v === "en" || v === "rw" || v === "fr";
}

/** Replace {name} placeholders in a template string. */
export function interpolate(template: string, params: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k) => (params[k] !== undefined ? String(params[k]) : `{${k}}`));
}
