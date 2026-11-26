/**
 * Shared card renderer for the popup and the full library.
 * It only builds DOM nodes; each page decides what the buttons do.
 */

function sourceLabel(entry) {
  if (entry.title) return entry.title;
  try {
    return new URL(entry.url).hostname;
  } catch {
    return entry.url || 'unknown page';
  }
}

function makeGrammar(entry) {
  const dictionary = entry.dictionary;
  if (!dictionary) return null;

  const row = document.createElement('div');
  row.className = 'card-grammar';

  const parts = [dictionary.genderLabel, dictionary.partOfSpeech].filter(Boolean);
  for (const part of parts) {
    const pill = document.createElement('span');
    pill.className = 'grammar-pill';
    pill.textContent = part;
    row.append(pill);
  }

  if (dictionary.pronunciation) {
    const ipa = document.createElement('span');
    ipa.className = 'grammar-pill pronunciation';
    ipa.textContent = `/${dictionary.pronunciation}/`;
    ipa.title = `Pronunciation from ${dictionary.source}`;
    row.append(ipa);
  }

  return row.hasChildNodes() ? row : null;
}

function actionButton(action, label, entry) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `card-action action-${action}`;
  button.dataset.action = action;
  button.dataset.id = entry.id;
  button.textContent = label;
  button.setAttribute('aria-label', `${label} ${entry.word}`);
  return button;
}

/**
 * Create one vocabulary card.
 * `actions` may include 'anki', 'picture', 'edit' and 'delete', in that order.
 */
export function createEntryCard(entry, actions = ['anki', 'picture', 'delete']) {
  const card = document.createElement('article');
  card.className = 'card';
  card.dataset.id = entry.id;

  const header = document.createElement('div');
  header.className = 'card-header';

  const word = document.createElement('div');
  word.className = 'card-word';
  word.textContent = entry.word;
  header.append(word);

  // Delete lives in the top-right corner: it is an occasional, destructive
  // action, so it should not sit next to the primary "Send to Anki" button.
  if (actions.includes('delete')) {
    header.append(actionButton('delete', 'Delete', entry));
  }
  card.append(header);

  if (entry.image?.thumb) {
    const figure = document.createElement('figure');
    figure.className = 'card-image-wrap';

    const image = document.createElement('img');
    image.className = 'card-image';
    image.src = entry.image.thumb;
    image.alt = entry.image.title || entry.word;
    image.loading = 'lazy';

    const caption = document.createElement('figcaption');
    caption.className = 'card-image-credit';
    caption.textContent = [entry.image.author, entry.image.license]
      .filter(Boolean)
      .join(' · ');

    figure.append(image, caption);
    card.append(figure);
  }

  if (entry.sentence) {
    const sentence = document.createElement('p');
    sentence.className = 'card-sentence';
    sentence.textContent = entry.sentence;
    card.append(sentence);
  }

  const grammar = makeGrammar(entry);
  if (grammar) card.append(grammar);

  const meta = document.createElement('div');
  meta.className = 'card-meta';

  const language = document.createElement('span');
  language.textContent = entry.language.toUpperCase();

  const dot = document.createElement('span');
  dot.className = 'dot';
  dot.setAttribute('aria-hidden', 'true');

  const source = document.createElement('span');
  source.className = 'card-source';
  source.textContent = sourceLabel(entry);
  source.title = sourceLabel(entry);

  const date = document.createElement('span');
  date.textContent = new Date(entry.createdAt).toLocaleDateString();

  meta.append(language, dot, source, dot.cloneNode(true), date);
  card.append(meta);

  const rowActions = actions.filter((action) => action !== 'delete');
  if (rowActions.length > 0) {
    const row = document.createElement('div');
    row.className = 'card-actions';
    const labels = {
      anki: 'Send to Anki',
      picture: entry.image ? 'Change picture' : 'Add picture',
      edit: 'Edit',
      delete: 'Delete',
    };
    for (const action of rowActions) {
      if (labels[action]) row.append(actionButton(action, labels[action], entry));
    }
    card.append(row);
  }

  return card;
}
