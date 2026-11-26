/**
 * The one setting we have today: which language the learner is studying.
 * browser.storage.local is small, synchronous-feeling, and perfect for a
 * single preference. Vocabulary entries live in IndexedDB instead.
 */
import { DEFAULT_LANGUAGE, isSupportedLanguage } from './languages.js';

const KEY = 'learningLanguage';
const DICTIONARY_KEY = 'dictionaryLookup';

export async function getLearningLanguage() {
  const stored = await browser.storage.local.get(KEY);
  return isSupportedLanguage(stored[KEY]) ? stored[KEY] : DEFAULT_LANGUAGE;
}

export async function setLearningLanguage(code) {
  if (!isSupportedLanguage(code)) {
    throw new Error(`Unsupported language: ${code}`);
  }
  await browser.storage.local.set({ [KEY]: code });
  return code;
}

/** Grammar lookup is on by default, but can be switched off in Options. */
export async function isDictionaryLookupEnabled() {
  const stored = await browser.storage.local.get(DICTIONARY_KEY);
  return stored[DICTIONARY_KEY] !== false;
}

export async function setDictionaryLookupEnabled(enabled) {
  await browser.storage.local.set({ [DICTIONARY_KEY]: Boolean(enabled) });
  return Boolean(enabled);
}
