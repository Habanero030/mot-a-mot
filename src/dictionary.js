/**
 * Optional dictionary enrichment for French.
 *
 * We ask French Wiktionary for the raw wikitext of the selected word and pull
 * out three small, useful facts: gender, part of speech and pronunciation.
 * No key, no payment, no AI. The word is sent to Wikimedia when this runs, so
 * the feature has an on/off switch in Options and results are cached locally.
 *
 * The parser is a pure function, so it can be tested without the network.
 */
import { fold, normalizeText } from './core.js';
import { getDictionaryCache, setDictionaryCache } from './storage.js';

export const DICTIONARY_LANGUAGES = ['fr'];
const API_URL = 'https://fr.wiktionary.org/w/api.php';
const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

const POS_LABELS = {
  nom: 'nom',
  verbe: 'verbe',
  adjectif: 'adjectif',
  adverbe: 'adverbe',
  'adjectif démonstratif': 'adjectif démonstratif',
  'adjectif possessif': 'adjectif possessif',
  pronom: 'pronom',
  préposition: 'préposition',
  conjonction: 'conjonction',
  interjection: 'interjection',
  article: 'article',
  numéral: 'numéral',
};

const GENDER_LABELS = {
  m: 'masculin',
  f: 'féminin',
  mf: 'masculin / féminin',
  n: 'neutre',
  inv: 'invariable',
};

/** Extract only the `== {{langue|fr}} ==` part of a Wiktionary page. */
export function extractFrenchSection(wikitext = '') {
  const match = String(wikitext).match(
    /^==\s*\{\{\s*langue\|fr\s*\}\}\s*==\s*([\s\S]*?)(?=^==\s*\{\{\s*langue\|[^{}]*\}\}\s*==|(?![\s\S]))/m,
  );
  return match ? match[1] : '';
}

/**
 * Turn wikitext into a small dictionary record.
 * Returns null when nothing useful is found.
 */
export function parseFrenchEntry(wikitext = '', word = '') {
  const french = extractFrenchSection(wikitext);
  if (!french) return null;

  const sectionRegex = /^===\s*\{\{\s*S\|([^|}]+)\|fr[^}]*\}\}\s*===\s*$/gm;
  const sections = [];
  let match;
  while ((match = sectionRegex.exec(french)) !== null) {
    sections.push({ pos: match[1].trim(), start: match.index, end: sectionRegex.lastIndex });
  }
  if (sections.length === 0) return null;

  for (const section of sections) {
    const body = french.slice(section.end, sections.find((s) => s.start > section.start)?.start ?? french.length);
    const headLine = body.split('\n').find((line) => /^\s*'''/.test(line));
    if (!headLine) continue;

    const genderMatch = headLine.match(/\{\{\s*(m|f|mf|n|inv)\s*(?:\|[^}]*)?\}\}/i);
    const pronunciationMatch = headLine.match(/\{\{\s*pron\|([^|}]+)/i);
    if (!genderMatch && !pronunciationMatch) continue;

    const gender = genderMatch ? genderMatch[1].toLowerCase() : null;

    return {
      gender,
      genderLabel: gender ? GENDER_LABELS[gender] ?? gender : null,
      partOfSpeech: POS_LABELS[section.pos] ?? section.pos,
      pronunciation: pronunciationMatch ? pronunciationMatch[1].trim() : null,
      source: 'fr.wiktionary.org',
      sourceUrl: `https://fr.wiktionary.org/wiki/${encodeURIComponent(normalizeText(word))}`,
      license: 'CC BY-SA 4.0',
    };
  }

  return null;
}

function cacheKey(word, language) {
  return `${language}:${fold(word, language)}`;
}

/**
 * Look up a word. French only for now. Network failures never throw: the
 * extension simply saves the word without grammar information.
 */
export async function lookup(word, language = 'fr') {
  if (!DICTIONARY_LANGUAGES.includes(language)) return null;

  const cleanWord = normalizeText(word);
  if (!cleanWord) return null;

  const key = cacheKey(cleanWord, language);
  const cached = await getDictionaryCache(key);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.value;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);

  try {
    const url = new URL(API_URL);
    url.search = new URLSearchParams({
      action: 'parse',
      page: cleanWord,
      prop: 'wikitext',
      format: 'json',
      formatversion: '2',
      origin: '*',
    }).toString();

    const response = await fetch(url.toString(), { signal: controller.signal });
    if (!response.ok) return null;

    const data = await response.json();
    if (data.error || !data.parse?.wikitext) return null;

    const value = parseFrenchEntry(data.parse.wikitext, cleanWord);
    if (value) await setDictionaryCache(key, value);
    return value;
  } catch (error) {
    console.debug('Dictionary lookup skipped', error);
    return null;
  } finally {
    clearTimeout(timer);
  }
}
