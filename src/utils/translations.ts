// Shim: catalogs now live in ./translations/{en,rw,fr}.ts (assembled in ./translations/index.ts).
// Existing imports of { translations, Language } from '../utils/translations' keep working.
export {
  translations,
  enTranslations,
  rwTranslations,
  frTranslations,
  SUPPORTED_LANGUAGES,
  getTranslations,
  isLanguage,
  interpolate,
} from "./translations/index";
export type { Language, TranslationKey, Translations } from "./translations/index";
