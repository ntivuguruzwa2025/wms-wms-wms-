// Localized API error messages. Clients send Accept-Language (e.g. "rw", "fr-FR,en")
// or ?lang=rw|fr|en; default is English. Messages are user-safe: no DB/technical detail.
// The web frontend maps codes to its own catalog and never displays these raw strings
// for registered codes; native API clients may display them directly.
const CATALOG = {
  UNAUTHENTICATED: {
    en: "Your session has expired. Please sign in again.",
    rw: "Igihe cy'urwunganire cyarangiye. Injira ukundi.",
    fr: "Votre session a expiré. Veuillez vous reconnecter.",
  },
  INVALID_CREDENTIALS: {
    en: "Invalid email or password.",
    rw: "Imeyili cyangwa ijambobanga ntariyo.",
    fr: "E-mail ou mot de passe invalide.",
  },
  ACCOUNT_INACTIVE: {
    en: "This account is inactive. Please contact an administrator.",
    rw: "Iyi konti ntikora. Vugana n'umuyobozi.",
    fr: "Ce compte est inactif. Veuillez contacter un administrateur.",
  },
  RATE_LIMITED: {
    en: "Too many attempts. Please wait a moment and try again.",
    rw: "Ugerageje cyane. Tegereza gato wongere ukagerageze.",
    fr: "Trop de tentatives. Veuillez patienter un instant puis réessayez.",
  },
  FORBIDDEN: {
    en: "You do not have permission to perform this action.",
    rw: "Nta ruhusa rwo gukora iki.",
    fr: "Vous n'avez pas l'autorisation d'effectuer cette action.",
  },
  FORBIDDEN_LOCATION_CHANGE: {
    en: "Capturers cannot change their assigned location. Please contact an administrator.",
    rw: "Abanditsi ntibashobora guhindura ahantu babaga wagenwe. Vugana n'umuyobozi.",
    fr: "Les capturateurs ne peuvent pas changer leur lieu assigné. Veuillez contacter un administrateur.",
  },
  FORBIDDEN_WORKER_ACCESS: {
    en: "You can only access your own workers.",
    rw: "Ushobora kubona abakozi bawe bonyine.",
    fr: "Vous ne pouvez accéder qu'à vos propres travailleurs.",
  },
  VALIDATION: {
    en: "Please check the form and try again.",
    rw: "Reba neza umufatizo wongere ukagerageze.",
    fr: "Veuillez vérifier le formulaire puis réessayer.",
  },
  PASSWORD_MISMATCH: {
    en: "Passwords do not match.",
    rw: "Amajambobanga ntiyuzura.",
    fr: "Les mots de passe ne correspondent pas.",
  },
  LOCATION_REQUIRED: {
    en: "Assigned location is required for capturers.",
    rw: "Ahantu wagenwe ni ngombwa ku banditsi.",
    fr: "Le lieu assigné est obligatoire pour les capturateurs.",
  },
  LOCATION_NOT_FOUND: {
    en: "Selected location does not exist. Please choose a valid location.",
    rw: "Ahantu wahowe ntabwo hahari. Hitamo ahantu nyayo.",
    fr: "Le lieu sélectionné n'existe pas. Veuillez choisir un lieu valide.",
  },
  LOCATION_EXISTS: {
    en: "A location with this name already exists.",
    rw: "Ahantu ufite iryo zina asanzweho.",
    fr: "Un lieu avec ce nom existe déjà.",
  },
  LOCATION_IN_USE: {
    en: "Location is in use and cannot be deleted.",
    rw: "Ahantu gahariho gukoreshwa; ntabwo hashobora gusibwa.",
    fr: "Ce lieu est utilisé et ne peut pas être supprimé.",
  },
  DUPLICATE: {
    en: "An account with this email or National ID already exists.",
    rw: "Konti ifite iyi meyili cyangwa iyi ndangamuntu irahari.",
    fr: "Un compte avec cet e-mail ou ce numéro d'identité existe déjà.",
  },
  NOT_FOUND: {
    en: "The requested record was not found.",
    rw: "Icyo ushaka nticyaboneka.",
    fr: "L'enregistrement demandé est introuvable.",
  },
  PASSWORD_INCORRECT: {
    en: "Your current password is incorrect.",
    rw: "Ijambobanga ryawe risanzweho ntiryo.",
    fr: "Votre mot de passe actuel est incorrect.",
  },
  PASSWORD_WEAK: {
    en: "Choose a stronger password (at least 6 characters, different from the current one).",
    rw: "Hitamo ijambobanga rikomeye (nibura inyuguti 6, ritandukanye n'irya mbere).",
    fr: "Choisissez un mot de passe plus fort (au moins 6 caractères, différent de l'actuel).",
  },
  PASSWORD_RESET_UNAVAILABLE: {
    en: "Password recovery is not available for this account. Please contact your administrator.",
    rw: "Kugarura ijambobanga ntibishoboka kuri konti iyi. Vugana n'umuyobozi wawe.",
    fr: "La récupération du mot de passe n'est pas disponible pour ce compte. Veuillez contacter votre administrateur.",
  },
  RESET_TOKEN_INVALID: {
    en: "This password reset link is invalid, expired, or has already been used. Please request a new one.",
    rw: "Iyi link yo kugarura ijambobanga ntimerewe, yarangiye, cyangwa yamaze gukoreshwa. Saba nshya.",
    fr: "Ce lien de réinitialisation est invalide, expiré ou déjà utilisé. Veuillez en demander un nouveau.",
  },
  METHOD_NOT_ALLOWED: {
    en: "This action is not allowed.",
    rw: "Iki gikorwa ntikwemewe.",
    fr: "Cette action n'est pas autorisée.",
  },
  PAYLOAD_TOO_LARGE: {
    en: "The request is too large.",
    rw: "Ibyo wohereje ni binini cyane.",
    fr: "La requête est trop volumineuse.",
  },
  ORIGIN_NOT_ALLOWED: {
    en: "This origin is not allowed to access the service.",
    rw: "Aha ntihafite uruhusa rwo gukoresha iyi serivisi.",
    fr: "Cette origine n'est pas autorisée à accéder au service.",
  },
  INTERNAL: {
    en: "Something went wrong. Please try again.",
    rw: "Habayeho ikosa. Ongera ugerageze.",
    fr: "Une erreur s'est produite. Veuillez réessayer.",
  },
  SYSTEM_RESET_FORBIDDEN: {
    en: "Only SUPER ADMIN can perform a system reset.",
    rw: "Umuyobozi mukuru bonyine ashobora gusubiza sisitemu.",
    fr: "Seul le SUPER ADMIN peut réinitialiser le système.",
  },
  SYSTEM_RESET_INVALID_PHRASE: {
    en: "The confirmation phrase does not match.",
    rw: "Ijambo ry'iyemeza ntirihura.",
    fr: "La phrase de confirmation ne correspond pas.",
  },
  SYSTEM_RESET_PASSWORD_INVALID: {
    en: "The administrator password is incorrect.",
    rw: "Ijambobanga ry'umuyobozi ntiryo.",
    fr: "Le mot de passe de l'administrateur est incorrect.",
  },
  SYSTEM_RESET_BACKUP_REQUIRED: {
    en: "A valid backup is required before resetting.",
    rw: "Inkunga nyayo irakenewe mbere yo gusubiza sisitemu.",
    fr: "Une sauvegarde valide est requise avant la réinitialisation.",
  },
  SYSTEM_RESET_BACKUP_INVALID: {
    en: "The referenced backup is invalid or missing.",
    rw: "Inkunga yerekanywe ntikora cyangwa ntabwo ihari.",
    fr: "La sauvegarde référencée est invalide ou manquante.",
  },
  SYSTEM_RESET_FAILED: {
    en: "System reset failed. No data was changed.",
    rw: "Gusubiza sisitemu byanze. Nta makuru yahindutse.",
    fr: "La réinitialisation du système a échoué. Aucune donnée n'a été modifiée.",
  },
  SYSTEM_BACKUP_FAILED: {
    en: "Database backup could not be created.",
    rw: "Inkunga y'amakuru ntabwo yashoboye gukorwa.",
    fr: "La sauvegarde de la base de données n'a pas pu être créée.",
  },
};

function pickLanguage(req) {
  const q = req && req.query ? String(req.query.lang || "") : "";
  const fromQuery = q.slice(0, 2).toLowerCase();
  if (fromQuery === "rw" || fromQuery === "fr" || fromQuery === "en") return fromQuery;
  const h = req && req.headers ? String(req.headers["accept-language"] || "") : "";
  const first = h.split(",")[0].trim().slice(0, 2).toLowerCase();
  if (first === "rw" || first === "fr" || first === "en") return first;
  return "en";
}

function localizedMessage(code, lang, fallback) {
  const entry = CATALOG[code];
  if (entry) return entry[lang] || entry.en;
  return fallback || CATALOG.INTERNAL[lang] || CATALOG.INTERNAL.en;
}

module.exports = { CATALOG, pickLanguage, localizedMessage };
