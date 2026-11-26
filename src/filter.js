/**
 * Pure search / filter / sort rules for the library view.
 *
 * Keeping this separate from the DOM means we can test it with `node --test`
 * and reuse the exact same behaviour in any future page.
 */
import { fold } from './core.js';

/**
 * Return a filtered + sorted copy of `entries`.
 *
 * `query` matches whole words in the word or sentence, so "chat prix" finds
 * entries containing both terms. `language` is either a code like "fr" or the
 * special value "all". `sort` is "newest", "oldest" or "alpha".
 */
export function filterEntries(entries = [], options = {}) {
  const { query = '', language = 'all', sort = 'newest' } = options;
  const terms = fold(query).split(/\s+/).filter(Boolean);

  const result = entries.filter((entry) => {
    if (language !== 'all' && entry.language !== language) return false;
    if (terms.length === 0) return true;

    const haystack = fold(`${entry.word} ${entry.sentence || ''}`, entry.language);
    return terms.every((term) => haystack.includes(term));
  });

  switch (sort) {
    case 'oldest':
      result.sort((a, b) => a.createdAt - b.createdAt);
      break;
    case 'alpha':
      result.sort((a, b) =>
        fold(a.word, a.language).localeCompare(fold(b.word, b.language)),
      );
      break;
    default:
      result.sort((a, b) => b.createdAt - a.createdAt);
  }

  return result;
}
