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
 * Find the dictionary form of a conjugated French verb.
 *
 * Wiktionary writes it in `{{fr-verbe-flexion|manger|ind.i.1s=oui}}`, but the
 * named parameters can come before the verb (`grp=3|aller`) or after it
 * (`ppr=oui|être`). So we take the first parameter that is not `key=value`.
 * A definition link such as "de [[manger]]" is a fallback for odd templates.
 */
export function extractFrenchInfinitive(body = '') {
  const text = String(body);
  const templates = text.match(/\{\{\s*fr-verbe-flexion\s*\|[^}]*\}\}/gi) || [];

  for (const template of templates) {
    const params = template
      .replace(/^\{\{\s*fr-verbe-flexion\s*\|/i, '')
      .replace(/\}\}\s*$/, '')
      .split('|')
      .map((part) => part.trim())
      .filter(Boolean);

    for (const param of params) {
      if (param.includes('=')) continue;
      if (/^[\p{L}\p{M}'’.\- ]+$/u.test(param)) return param;
    }

    const named = params.find((param) => /^verbe\s*=/i.test(param));
    if (named) return named.replace(/^verbe\s*=/i, '').trim();
  }

  const simple = text.match(/\{\{\s*(?:fr-verbe|verbe fr)\s*\|\s*([^|}]+)/i);
  if (simple) return simple[1].trim();

  const link = text.match(/de\s*\[\[([^\]|#]+)/i);
  if (link) return link[1].trim();

  return null;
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
    const infinitive = /^verbe/i.test(section.pos) ? extractFrenchInfinitive(body) : null;

    return {
      gender,
      genderLabel: gender ? GENDER_LABELS[gender] ?? gender : null,
      partOfSpeech: POS_LABELS[section.pos] ?? section.pos,
      pronunciation: pronunciationMatch ? pronunciationMatch[1].trim() : null,
      infinitive,
      source: 'fr.wiktionary.org',
      sourceUrl: `https://fr.wiktionary.org/wiki/${encodeURIComponent(normalizeText(word))}`,
      license: 'CC BY-SA 4.0',
    };
  }

  return null;
}

function cacheKey(word, language) {
  // v2 records include the infinitive; old cached records are ignored so a
  // one-time refresh can fill in dictionary forms for verbs saved earlier.
  return `v2:${language}:${fold(word, language)}`;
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
