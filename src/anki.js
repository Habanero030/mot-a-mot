/**
 * AnkiConnect bridge.
 *
 * AnkiConnect is a free Anki add-on (code 2055492159) that exposes a small
 * local HTTP API on port 8765. We send one note per vocabulary entry to the
 * built-in "Basic" model in a deck called "mot-à-mot".
 *
 * Nothing here needs an account, a cloud service, or a paid API. If Anki is
 * closed, the send button reports a friendly error and the word stays safe in
 * the local library.
 */

export const ANKI_URL = 'http://127.0.0.1:8765';
export const DECK_NAME = 'mot-à-mot';

export function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function hostname(entry) {
  try {
    return new URL(entry.url).hostname;
  } catch {
    return entry.url || 'unknown page';
  }
}

/** Pure: build the note payload so it can be tested without Anki running. */
export function buildAnkiNote(entry) {
  const grammar = entry.dictionary
    ? [
        entry.dictionary.genderLabel,
        entry.dictionary.partOfSpeech,
        entry.dictionary.pronunciation ? `/${entry.dictionary.pronunciation}/` : null,
      ].filter(Boolean).join(' · ')
    : '';

  const source = entry.title || hostname(entry);
  const back = [];

  if (entry.sentence) {
    back.push(`<div class="dsentence">${escapeHtml(entry.sentence)}</div>`);
  }
  if (source) {
    back.push(
      `<div class="dsource"><a href="${escapeHtml(entry.url)}">${escapeHtml(source)}</a></div>`,
    );
  }
  if (entry.dictionary?.source) {
    back.push(
      `<div class="dcredit">Grammar: ${escapeHtml(entry.dictionary.source)} (${escapeHtml(entry.dictionary.license || '')})</div>`,
    );
  }

  const tags = ['mot-a-mot', entry.language];
  if (entry.dictionary?.gender) tags.push(`gender-${entry.dictionary.gender}`);

  return {
    deckName: DECK_NAME,
    modelName: 'Basic',
    fields: {
      Front: `<div class="dword">${escapeHtml(entry.word)}</div>${
        grammar ? `<div class="dgrammar">${escapeHtml(grammar)}</div>` : ''
      }`,
      Back: back.join(''),
    },
    tags,
    options: {
      allowDuplicate: false,
      duplicateScope: 'deck',
    },
  };
}

export async function ankiRequest(action, params = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);

  try {
    const response = await fetch(ANKI_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, version: 6, params }),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error('AnkiConnect returned an error. Is Anki running?');
    }

    const data = await response.json();
    if (data.error) throw new Error(data.error);
    return data.result;
  } catch (error) {
    if (error.name === 'AbortError') {
      throw new Error('Could not reach AnkiConnect. Open Anki and try again.');
    }
    if (error instanceof TypeError) {
      throw new Error('AnkiConnect is not reachable. Install the add-on and keep Anki open.');
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export async function checkAnki() {
  return ankiRequest('version');
}

/**
 * Send one entry. Returns 'created' or 'duplicate'.
 * AnkiConnect refuses duplicates because our note options set
 * allowDuplicate: false. For our workflow "already in the deck" is a success,
 * not an error, so we normalise that case here.
 */
export async function sendToAnki(entry) {
  await ankiRequest('createDeck', { deck: DECK_NAME });
  try {
    await ankiRequest('addNote', { note: buildAnkiNote(entry) });
    return 'created';
  } catch (error) {
    if (/duplicate/i.test(error.message)) return 'duplicate';
    throw error;
  }
}
