/**
 * Free picture suggestions from Wikimedia.
 *
 * One contract: `suggest(word, language)` returns up to four candidates:
 *   { id, title, thumb, full, author, license, licenseUrl, descriptionUrl, source }
 *
 * Design rules:
 *  - No API key, no payment, no AI, no cloud service of our own.
 *  - A candidate is only *suggested*. Nothing is saved until the learner picks
 *    one, and every candidate carries its author and licence.
 *  - Results are cached locally for 7 days so repeated clicks stay cheap.
 *
 * The parsing helpers below are pure and exported for unit tests. Only
 * `suggest()` talks to the network.
 */
import { fold, normalizeText } from '../core.js';
import { getImageCache, setImageCache } from '../storage.js';

const COMMONS_API = 'https://commons.wikimedia.org/w/api.php';
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_CANDIDATES = 4;
const ALLOWED_EXTENSIONS = /\.(jpe?g|png|webp|gif|bmp)$/i;

/** Wikimedia appends utm_* tracking parameters. They are not part of the URL. */
export function stripTrackingParams(url = '') {
  try {
    const parsed = new URL(String(url));
    for (const key of [...parsed.searchParams.keys()]) {
      if (key.startsWith('utm_')) parsed.searchParams.delete(key);
    }
    return parsed.toString();
  } catch {
    return String(url || '');
  }
}

/** Metadata values arrive as tiny HTML fragments such as <a href=...>Name</a>. */
export function stripHtml(value = '') {
  return String(value || '')
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/** We only want normal bitmap photos, not SVGs, diagrams, or PDFs. */
export function isUsableImageUrl(url = '') {
  try {
    return ALLOWED_EXTENSIONS.test(new URL(String(url)).pathname);
  } catch {
    return false;
  }
}

export function titleFromImageUrl(url = '') {
  try {
    const name = decodeURIComponent(new URL(String(url)).pathname.split('/').pop() || '');
    return name ? `File:${name.replace(/_/g, ' ')}` : null;
  } catch {
    return null;
  }
}

/** Pure: turn one Commons `imageinfo` page into our candidate shape. */
export function parseCommonsPage(page = {}) {
  const info = Array.isArray(page.imageinfo) ? page.imageinfo[0] : null;
  if (!info || page.missing) return null;

  const full = stripTrackingParams(info.url || '');
  if (!isUsableImageUrl(full)) return null;

  const meta = info.extmetadata || {};
  const medium = stripTrackingParams(info.thumburl || full);
  return {
    id: `commons-${page.pageid || page.title || full}`,
    title: String(page.title || '').replace(/^File:/, '') || 'Picture',
    thumb: medium,
    // A ~960px version is ideal for an Anki card; the full original can be
    // tens of megabytes and would make the collection slow and bulky.
    medium,
    full,
    author: stripHtml(meta.Artist?.value || '') || 'Unknown author',
    license: stripHtml(meta.LicenseShortName?.value || '') || 'See source page',
    licenseUrl: stripTrackingParams(meta.LicenseUrl?.value || ''),
    descriptionUrl: stripTrackingParams(info.descriptionurl || ''),
    source: 'commons',
  };
}

async function apiGet(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`Wikimedia API returned ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

function apiUrl(base, params) {
  const url = new URL(base);
  url.search = new URLSearchParams(params).toString();
  return url.toString();
}

/** The lead image of the word's Wikipedia article, if it has one. */
async function wikipediaLead(word, language) {
  const base = `https://${language}.wikipedia.org/w/api.php`;
  const data = await apiGet(
    apiUrl(base, {
      action: 'query',
      titles: word,
      prop: 'pageimages',
      piprop: 'thumbnail|original',
      pithumbsize: '600',
      redirects: '1',
      format: 'json',
      formatversion: '2',
    }),
  );

  const page = data?.query?.pages?.[0];
  const source = page?.original?.source || page?.thumbnail?.source;
  if (!source || !isUsableImageUrl(source)) return null;

  return {
    url: stripTrackingParams(source),
    thumbUrl: stripTrackingParams(page?.thumbnail?.source || source),
    article: page.title || word,
    title: titleFromImageUrl(source),
  };
}

/** Ask Commons for imageinfo (author, licence, thumbnail) on a set of files. */
async function commonsImageInfo(titles) {
  if (titles.length === 0) return [];
  const data = await apiGet(
    apiUrl(COMMONS_API, {
      action: 'query',
      titles: titles.join('|'),
      prop: 'imageinfo',
      iiprop: 'url|extmetadata',
      iiurlwidth: '960',
      format: 'json',
      formatversion: '2',
    }),
  );
  const pages = data?.query?.pages || [];
  return pages.map(parseCommonsPage).filter(Boolean);
}

/** Broader fallback candidates when the article has no useful lead image. */
async function commonsSearch(word, language) {
  const data = await apiGet(
    apiUrl(COMMONS_API, {
      action: 'query',
      generator: 'search',
      gsrsearch: /\s/.test(word) ? `filetype:bitmap ${word}` : `intitle:${word} filetype:bitmap`,
      gsrnamespace: '6',
      gsrlimit: '6',
      prop: 'imageinfo',
      iiprop: 'url|extmetadata',
      iiurlwidth: '960',
      format: 'json',
      formatversion: '2',
    }),
  );
  const pages = data?.query?.pages || [];
  return pages
    .map(parseCommonsPage)
    .filter(Boolean)
    .sort((a, b) => (a.index ?? 99) - (b.index ?? 99));
}

/** Network part of the provider. Kept separate so it can be tested or replaced. */
export async function fetchSuggestions(word, language = 'fr') {
  const clean = normalizeText(word);
  if (!clean) return { candidates: [], note: 'No word to look up.' };

  // One source failing must not kill the other one.
  const [leadResult, searchResult] = await Promise.allSettled([
    wikipediaLead(clean, language),
    commonsSearch(clean, language),
  ]);

  const lead = leadResult.status === 'fulfilled' ? leadResult.value : null;
  const search = searchResult.status === 'fulfilled' ? searchResult.value : [];

  let leadCandidate = null;
  if (lead?.title) {
    const infos = await commonsImageInfo([lead.title]).catch(() => []);
    const articleUrl = `https://${language}.wikipedia.org/wiki/${encodeURIComponent(
      lead.article.replace(/ /g, '_'),
    )}`;
    leadCandidate = infos[0]
      ? {
          ...infos[0],
          id: 'wikipedia-lead',
          source: 'wikipedia',
          medium: lead.thumbUrl || infos[0].medium,
          descriptionUrl: articleUrl,
        }
      : {
          id: 'wikipedia-lead',
          title: lead.title.replace(/^File:/, ''),
          thumb: lead.thumbUrl,
          medium: lead.thumbUrl,
          full: lead.url,
          author: 'Unknown author',
          license: 'See source page',
          licenseUrl: '',
          descriptionUrl: articleUrl,
          source: 'wikipedia',
        };
  }

  const seen = new Set();
  const candidates = [];
  for (const candidate of [leadCandidate, ...search].filter(Boolean)) {
    if (seen.has(candidate.full)) continue;
    seen.add(candidate.full);
    candidates.push(candidate);
    if (candidates.length === MAX_CANDIDATES) break;
  }

  return { candidates, note: candidates.length ? '' : 'No pictures found for this word.' };
}

/** Public contract used by the image picker. */
export async function suggest(word, language = 'fr') {
  const key = `${language}:${fold(word, language)}:images`;
  const cached = await getImageCache(key);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) return cached.value;

  const value = await fetchSuggestions(word, language);
  // Only cache success, so a temporary network failure can be retried.
  if (value.candidates.length) await setImageCache(key, value);
  return value;
}
