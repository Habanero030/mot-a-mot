/**
 * The one setting we have today: which language the learner is studying.
 * browser.storage.local is small, synchronous-feeling, and perfect for a
 * single preference. Vocabulary entries live in IndexedDB instead.
 */
import { DEFAULT_LANGUAGE, isSupportedLanguage } from './languages.js';

const KEY = 'learningLanguage';
const DICTIONARY_KEY = 'dictionaryLookup';
const IMAGE_KEY = 'imageLookup';
const INFINITIVE_MIGRATION_KEY = 'infinitiveMigrationDone';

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

/**
 * Picture search is opt-out like grammar lookup: on by default, but a learner
 * who wants a strictly offline extension can switch it off in Options.
 */
export async function isImageLookupEnabled() {
  const stored = await browser.storage.local.get(IMAGE_KEY);
  return stored[IMAGE_KEY] !== false;
}

export async function setImageLookupEnabled(enabled) {
  await browser.storage.local.set({ [IMAGE_KEY]: Boolean(enabled) });
  return Boolean(enabled);
}

/**
 * One-time marker for the upgrade that added French infinitive extraction.
 * Old cached grammar records have no `infinitive`, so they need a fresh lookup.
 */
export async function wasInfinitiveMigrationDone() {
  const stored = await browser.storage.local.get(INFINITIVE_MIGRATION_KEY);
  return stored[INFINITIVE_MIGRATION_KEY] === true;
}

export async function markInfinitiveMigrationDone() {
  await browser.storage.local.set({ [INFINITIVE_MIGRATION_KEY]: true });
}
