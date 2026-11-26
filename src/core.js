/**
 * Pure rules for mot-à-mot.
 *
 * Nothing in this file touches the browser, a database, or the network.
 * That makes it easy to test with `node --test` and easy to reason about.
 */

/** Sentence endings we recognise in several writing systems. */
const SENTENCE_END = /[.!?。！？…](?=\s|$)/;

/** Turn messy selected text into a stable, human-readable form. */
export function normalizeText(value = '') {
  return String(value)
    .replace(/\u00a0/g, ' ') // non-breaking spaces -> normal spaces
    .replace(/\s+/g, ' ')
    .trim()
    .normalize('NFC');
}

/** Lowercase using the learning language when possible. */
export function fold(text, language = 'fr') {
  const value = normalizeText(text);
  try {
    return value.toLocaleLowerCase(language);
  } catch {
    return value.toLowerCase();
  }
}

/**
 * Two entries are "the same word" when their folded, normalized text matches
 * within the same learning language. The language is part of the key on purpose:
 * "chat" in French and "chat" in English are different learning items.
 */
export function makeDedupeKey(word, language = 'fr') {
  return `${language}:${fold(word, language)}`;
}

/**
 * Find the sentence around the selected text.
 *
 * The content script gives us both the selection and the text of its nearest
 * paragraph-like block. We look for the selection inside that block and expand
 * to the previous/next sentence boundary. If the selection cannot be found, we
 * keep the whole block (trimmed) as a best-effort fallback.
 */
export function extractSentence(contextText = '', selectedText = '') {
  const context = normalizeText(contextText);
  const needle = normalizeText(selectedText);
  if (!context || !needle) return '';

  const haystack = fold(context);
  const target = fold(needle);

  let index = haystack.indexOf(target);
  if (index === -1) {
    // Fall back to the first token if punctuation or spacing differs.
    const firstToken = target.split(' ')[0];
    if (firstToken) index = haystack.indexOf(firstToken);
  }
  if (index === -1) return context.slice(0, 300);

  const before = context.slice(0, index);
  const afterStart = index + needle.length;
  const after = context.slice(afterStart);

  let start = 0;
  const endsBefore = new RegExp(SENTENCE_END.source, 'g');
  let match;
  while ((match = endsBefore.exec(before)) !== null) {
    start = match.index + match[0].length;
  }

  const endMatch = after.match(SENTENCE_END);
  const end = afterStart + (endMatch ? endMatch.index + endMatch[0].length : after.length);

  return normalizeText(context.slice(start, end)).slice(0, 500);
}

function defaultId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `entry_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Build a complete entry from what the content script captured.
 *
 * `now` and `makeId` are injectable so tests get deterministic results.
 * `image` is reserved for the later image-suggestion phase and is always null
 * in this version.
 */
export function buildEntry(source = {}, language = 'fr', options = {}) {
  const now = options.now ?? Date.now();
  const makeId = options.makeId ?? defaultId;

  const word = normalizeText(source.selectionText);
  const sentence = extractSentence(source.contextText, word);

  return {
    id: makeId(),
    word,
    sentence,
    language,
    url: String(source.url || ''),
    title: normalizeText(source.title),
    dedupeKey: makeDedupeKey(word, language),
    createdAt: now,
    updatedAt: now,
    dictionary: null,
    image: null,
  };
}
