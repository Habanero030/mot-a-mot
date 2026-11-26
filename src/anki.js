/**
 * AnkiConnect bridge.
 *
 * AnkiConnect is a free Anki add-on (code 2055492159) that exposes a small
 * local HTTP API on port 8765. We create one note per vocabulary entry in a
 * deck called "mot-à-mot".
 *
 * Different Anki profiles ship different note types. We therefore ask Anki
 * which note type to use and map our fields onto whichever one it has. The
 * preferred type is "3. All-Purpose Card", which is designed for this kind of
 * word + sentence learning; "Basic" and other Basic variants are fallbacks.
 *
 * Nothing here needs an account, a cloud service, or a paid API. If Anki is
 * closed, the send button reports a friendly error and the word stays safe in
 * the local library.
 */

export const ANKI_URL = 'http://127.0.0.1:8765';
export const DECK_NAME = 'mot-à-mot';
export const PREFERRED_MODELS = ['3. All-Purpose Card', 'Basic'];

const ALL_PURPOSE_WORD = 'Back (a single word/phrase, no context)';
const ALL_PURPOSE_EXTRA =
  '- Extra Info (Pronunciation, personal connections, conjugations, etc)';

export function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** File extension from a Wikimedia URL, used for the Anki media filename. */
export function imageExtension(url = '') {
  try {
    const match = new URL(String(url)).pathname.match(/\.(jpe?g|png|webp|gif|bmp)$/i);
    if (!match) return 'jpg';
    const ext = match[1].toLowerCase();
    return ext === 'jpeg' ? 'jpg' : ext;
  } catch {
    return 'jpg';
  }
}

/** Stable, ASCII-only media filename so Anki can store the chosen picture. */
export function imageFileName(entry = {}) {
  const word = String(entry.word || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32) || 'word';
  const id = String(entry.id || '0').replace(/[^\w-]/g, '').slice(0, 8);
  return `motamot_${word}_${id}.${imageExtension(entry.image?.full)}`;
}

/** Pure: the HTML tag that shows the chosen image on a card. */
export function imageHtml(entry = {}) {
  const file = entry.image?.ankiFileName;
  if (!file) return '';
  return `<img src="${escapeHtml(file)}" alt="${escapeHtml(entry.word)}">`;
}

/** Pure: attribution line for the chosen picture. */
export function imageCreditHtml(entry = {}) {
  if (!entry.image?.title) return '';
  const source = entry.image.descriptionUrl
    ? `<a href="${escapeHtml(entry.image.descriptionUrl)}">${escapeHtml(entry.image.title)}</a>`
    : escapeHtml(entry.image.title);
  const by = entry.image.author ? ` by ${escapeHtml(entry.image.author)}` : '';
  const license = entry.image.license ? ` · ${escapeHtml(entry.image.license)}` : '';
  return `Picture: ${source}${by}${license}`;
}

function hostname(entry) {
  try {
    return new URL(entry.url).hostname;
  } catch {
    return entry.url || 'unknown page';
  }
}

/** Grammar badges as one short line, e.g. "masculin · nom · /ʃa/". */
function grammarLine(entry, includePronunciation = true) {
  if (!entry.dictionary) return '';
  return [
    entry.dictionary.genderLabel,
    entry.dictionary.partOfSpeech,
    includePronunciation && entry.dictionary.pronunciation
      ? `/${entry.dictionary.pronunciation}/`
      : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/**
 * Front side of a card must not reveal the answer. IPA gives away the spoken
 * word, so it stays on the back (in "Extra Info") only.
 */
export function frontGrammarLine(entry) {
  return grammarLine(entry, false);
}

/** The dictionary form is easier to look up than a conjugated form. */
export function answerWord(entry) {
  return entry.dictionary?.infinitive || entry.word;
}

/** Sentence with the target word replaced by a blank, for the cloze-style card. */
export function blankWord(sentence = '', word = '') {
  if (!sentence || !word) return escapeHtml(sentence);
  const pattern = word
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\s+/g, '\\s+');
  try {
    return escapeHtml(String(sentence).replace(new RegExp(pattern, 'i'), '____'));
  } catch {
    return escapeHtml(sentence);
  }
}

/**
 * Pure: map an entry onto the fields of the chosen note type.
 * Kept separate from the network code so it can be tested without Anki.
 */
export function buildFields(entry, fieldNames = ['Front', 'Back']) {
  const grammar = grammarLine(entry);
  const frontGrammar = frontGrammarLine(entry);
  const source = entry.title || hostname(entry);
  const sentence = entry.sentence || '';
  const infinitive = answerWord(entry);

  const extra = [
    grammar ? `Grammar: ${grammar}` : '',
    infinitive !== entry.word ? `Dictionary form: ${escapeHtml(infinitive)}` : '',
    source ? `<a href="${escapeHtml(entry.url)}">${escapeHtml(source)}</a>` : '',
    entry.dictionary?.source
      ? `Grammar source: ${escapeHtml(entry.dictionary.source)} (${escapeHtml(entry.dictionary.license || '')})`
      : '',
    imageCreditHtml(entry),
  ]
    .filter(Boolean)
    .join('<br>');

  // Standard Basic model.
  if (fieldNames.includes('Front') && fieldNames.includes('Back')) {
    const back = [];
    if (infinitive !== entry.word) {
      back.push(`<div class="dword">${escapeHtml(infinitive)}</div>`);
    }
    if (sentence) back.push(`<div class="dsentence">${escapeHtml(sentence)}</div>`);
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
    if (imageCreditHtml(entry)) {
      back.push(`<div class="dcredit">${imageCreditHtml(entry)}</div>`);
    }
    return {
      Front: `${imageHtml(entry)}<div class="dword">${escapeHtml(entry.word)}</div>${
        frontGrammar ? `<div class="dgrammar">${escapeHtml(frontGrammar)}</div>` : ''
      }`,
      Back: back.join(''),
    };
  }

  // "3. All-Purpose Card" and similar community models.
  if (fieldNames.includes(ALL_PURPOSE_WORD)) {
    return {
      'Front (Example with word blanked out or missing)': blankWord(sentence, entry.word),
      'Front (Picture)': imageHtml(entry),
      'Front (Definitions, base word, etc.)': escapeHtml(frontGrammar),
      [ALL_PURPOSE_WORD]: escapeHtml(infinitive),
      '- The full sentence (no words blanked out)': escapeHtml(sentence),
      [ALL_PURPOSE_EXTRA]: extra,
      '• Make 2 cards? (y = yes, blank = no)': '',
      '• Test Spelling (Insert sound file/pronunciation here to test, leave blank otherwise)': '',
      '(Copy and paste area)': '',
    };
  }

  // Unknown model: fill its first two fields in a sensible order.
  const fields = {};
  if (fieldNames[0]) fields[fieldNames[0]] = escapeHtml(entry.word);
  if (fieldNames[1]) fields[fieldNames[1]] = extra;
  return fields;
}

/**
 * Pure: build the note payload so it can be tested without Anki running.
 * `fieldNames` decides which field mapping is used.
 */
export function buildAnkiNote(entry, modelName = PREFERRED_MODELS[1], fieldNames = ['Front', 'Back']) {
  const tags = ['mot-a-mot', entry.language];
  if (entry.dictionary?.gender) tags.push(`gender-${entry.dictionary.gender}`);

  return {
    deckName: DECK_NAME,
    modelName,
    fields: buildFields(entry, fieldNames),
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

/** Pure: choose the best note type available in this Anki profile. */
export function pickModelName(names = []) {
  const list = Array.isArray(names) ? names : [];
  for (const preferred of PREFERRED_MODELS) {
    if (list.includes(preferred)) return preferred;
  }
  const basicLike = list.filter((name) => /^basic\b/i.test(name)).sort();
  return basicLike[0] ?? null;
}

/** Ask Anki for its note type and field names, creating a fallback if needed. */
export async function resolveModelTemplate() {
  const names = await ankiRequest('modelNames');
  const name = pickModelName(names);

  if (!name) {
    await ankiRequest('createModel', {
      modelName: PREFERRED_MODELS[1],
      inOrderFields: ['Front', 'Back'],
      css: '.dword { font-size: 22px; font-weight: bold; } .dgrammar { color: #226344; }',
      cardTemplates: [
        {
          Name: 'Card 1',
          Front: '{{Front}}',
          Back: '{{FrontSide}}<hr id="answer">{{Back}}',
        },
      ],
    });
    console.debug('Created Anki note type', PREFERRED_MODELS[1]);
    return { name: PREFERRED_MODELS[1], fields: ['Front', 'Back'] };
  }

  const fields = await ankiRequest('modelFieldNames', { modelName: name });
  console.debug('Using Anki note type', name);
  return { name, fields };
}

/** Download the chosen picture and return raw base64 for AnkiConnect. */
async function fetchImageBase64(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Could not download the chosen picture.');
  const blob = await response.blob();
  if (blob.size > 8 * 1024 * 1024) {
    throw new Error('That picture is too large for an Anki card.');
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = () => reject(new Error('Could not read the chosen picture.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Send one entry. Returns 'created' or 'duplicate'.
 * AnkiConnect refuses duplicates because our note options set
 * allowDuplicate: false. "Already in the deck" is a success for our workflow,
 * so we normalise that case here.
 */
export async function sendToAnki(entry) {
  await ankiRequest('createDeck', { deck: DECK_NAME });
  const { name, fields } = await resolveModelTemplate();

  // The media filename has to exist on the note before we build the fields, so
  // we work on a prepared copy and never mutate the stored entry.
  const prepared = entry.image?.full
    ? { ...entry, image: { ...entry.image, ankiFileName: imageFileName(entry) } }
    : entry;

  if (prepared.image?.ankiFileName) {
    const data = await fetchImageBase64(prepared.image.medium || prepared.image.full);
    await ankiRequest('storeMediaFile', {
      filename: prepared.image.ankiFileName,
      data,
    });
  }

  try {
    await ankiRequest('addNote', { note: buildAnkiNote(prepared, name, fields) });
    return 'created';
  } catch (error) {
    if (/duplicate/i.test(error.message)) return 'duplicate';
    throw error;
  }
}
