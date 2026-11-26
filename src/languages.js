/**
 * Languages offered in the picker. mot-à-mot supports many languages; the
 * learner picks one active language, and each saved entry remembers its own.
 */
export const LANGUAGES = [
  { code: 'ar', label: 'Arabic', native: 'العربية' },
  { code: 'zh', label: 'Chinese', native: '中文' },
  { code: 'en', label: 'English', native: 'English' },
  { code: 'fr', label: 'French', native: 'Français' },
  { code: 'de', label: 'German', native: 'Deutsch' },
  { code: 'it', label: 'Italian', native: 'Italiano' },
  { code: 'ja', label: 'Japanese', native: '日本語' },
  { code: 'ko', label: 'Korean', native: '한국어' },
  { code: 'pt', label: 'Portuguese', native: 'Português' },
  { code: 'ru', label: 'Russian', native: 'Русский' },
  { code: 'es', label: 'Spanish', native: 'Español' },
];

export const DEFAULT_LANGUAGE = 'fr';

export function getLanguage(code) {
  return LANGUAGES.find((language) => language.code === code) ?? null;
}

export function isSupportedLanguage(code) {
  return LANGUAGES.some((language) => language.code === code);
}
