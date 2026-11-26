/**
 * Full library page.
 *
 * Responsibilities kept small and separate:
 *  - load entries from storage
 *  - let the pure filter.js rules decide what is visible
 *  - hand card rendering to ui.js
 *  - wire up edit / delete / send-to-Anki actions
 */
import { LANGUAGES } from './languages.js';
import { deleteEntry, getAllEntries, getByDedupeKey, putEntry } from './storage.js';
import { createEntryCard } from './ui.js';
import { sendToAnki } from './anki.js';
import { filterEntries } from './filter.js';
import { makeDedupeKey, normalizeText } from './core.js';
import { pickImage } from './image-picker.js';

const $ = (selector) => document.querySelector(selector);

const searchInput = $('#search');
const languageSelect = $('#language-filter');
const sortSelect = $('#sort');
const container = $('#entries');
const summary = $('#summary');
const empty = $('#empty');
const status = $('#status');
const sendAllButton = $('#send-all');

const dialog = $('#edit-dialog');
const editForm = $('#edit-form');
const editId = $('#edit-id');
const editWord = $('#edit-word');
const editSentence = $('#edit-sentence');
const editCancel = $('#edit-cancel');

let allEntries = [];
let visibleEntries = [];
let pendingDeleteId = null;
let pendingResetTimer = null;

function setStatus(message, isError = false) {
  status.textContent = message;
  status.classList.toggle('is-error', isError);
}

function broadcast(reason) {
  browser.runtime
    .sendMessage({ type: 'motamot:changed', reason })
    .catch(() => {});
}

function populateLanguages() {
  const options = [
    new Option('All languages', 'all'),
    ...LANGUAGES.map((language) => new Option(`${language.native} · ${language.label}`, language.code)),
  ];
  languageSelect.replaceChildren(...options);
  languageSelect.value = 'all';
}

function render() {
  container.replaceChildren(
    ...visibleEntries.map((entry) => createEntryCard(entry, ['anki', 'picture', 'edit', 'delete'])),
  );
  empty.hidden = visibleEntries.length > 0;
  const total = allEntries.length;
  const shown = visibleEntries.length;
  summary.textContent =
    shown === total
      ? `${total} word${total === 1 ? '' : 's'}`
      : `${shown} of ${total} words`;
}

function applyFilters() {
  visibleEntries = filterEntries(allEntries, {
    query: searchInput.value,
    language: languageSelect.value,
    sort: sortSelect.value,
  });
  pendingDeleteId = null;
  clearTimeout(pendingResetTimer);
  render();
}

async function refresh() {
  allEntries = await getAllEntries();
  applyFilters();
}

function findEntry(id) {
  return allEntries.find((entry) => entry.id === id) ?? null;
}

// ---------------------------------------------------------------------------
// Edit
// ---------------------------------------------------------------------------

function openEdit(entry) {
  editId.value = entry.id;
  editWord.value = entry.word;
  editSentence.value = entry.sentence || '';
  setStatus('');
  dialog.showModal();
  editWord.focus();
  editWord.select();
}

editForm.addEventListener('submit', async (event) => {
  event.preventDefault();

  const entry = findEntry(editId.value);
  if (!entry) return;

  const word = normalizeText(editWord.value);
  if (!word) {
    setStatus('The word cannot be empty.', true);
    return;
  }

  const sentence = normalizeText(editSentence.value);
  const dedupeKey = makeDedupeKey(word, entry.language);

  try {
    // If the new key belongs to a different entry, the unique index would
    // reject the write. Check first so we can show a human-readable message.
    const collision = await getByDedupeKey(dedupeKey);
    if (collision && collision.id !== entry.id) {
      setStatus(`“${word}” is already in your library for this language.`, true);
      return;
    }

    await putEntry({ ...entry, word, sentence, dedupeKey });
    dialog.close();
    setStatus('Changes saved.');
    await refresh();
    broadcast('edited');
  } catch (error) {
    console.error('Could not save edit', error);
    setStatus('Could not save that change.', true);
  }
});

editCancel.addEventListener('click', () => dialog.close());

// ---------------------------------------------------------------------------
// Delete (two-click confirmation, same as the popup)
// ---------------------------------------------------------------------------

function resetDeleteButton(button) {
  button.textContent = 'Delete';
  button.classList.remove('confirming');
}

async function handleDelete(button) {
  const id = button.dataset.id;

  if (pendingDeleteId !== id) {
    pendingDeleteId = id;
    button.textContent = 'Sure?';
    button.classList.add('confirming');
    clearTimeout(pendingResetTimer);
    pendingResetTimer = setTimeout(() => {
      if (pendingDeleteId === id) {
        pendingDeleteId = null;
        resetDeleteButton(button);
      }
    }, 4000);
    return;
  }

  clearTimeout(pendingResetTimer);
  pendingDeleteId = null;
  button.disabled = true;
  button.textContent = 'Deleting…';

  try {
    await deleteEntry(id);
    setStatus('Word deleted.');
    await refresh();
    broadcast('deleted');
  } catch (error) {
    console.error('Could not delete entry', error);
    button.disabled = false;
    resetDeleteButton(button);
    setStatus('Could not delete that word.', true);
  }
}

// ---------------------------------------------------------------------------
// Anki
// ---------------------------------------------------------------------------

async function handleAnki(button) {
  const entry = findEntry(button.dataset.id);
  if (!entry) return;

  button.disabled = true;
  button.textContent = 'Sending…';
  setStatus('Sending to Anki…');

  try {
    const result = await sendToAnki(entry);
    button.textContent = result === 'duplicate' ? 'In Anki ✓' : 'Sent ✓';
    setStatus(
      result === 'duplicate'
        ? `“${entry.word}” was already in Anki.`
        : `“${entry.word}” sent to Anki.`,
    );
  } catch (error) {
    console.error('Could not send to Anki', error);
    setStatus(error.message || 'Could not reach Anki.', true);
    button.textContent = 'Retry';
  } finally {
    button.disabled = false;
  }
}

// ---------------------------------------------------------------------------
// Pictures
// ---------------------------------------------------------------------------

async function handlePicture(button) {
  const entry = findEntry(button.dataset.id);
  if (!entry) return;

  button.disabled = true;
  button.textContent = 'Pictures…';

  try {
    const choice = await pickImage(entry);
    if (choice?.remove) {
      await putEntry({ ...entry, image: null });
      setStatus('Picture removed.');
    } else if (choice) {
      await putEntry({ ...entry, image: { ...choice, chosenAt: Date.now() } });
      setStatus('Picture saved.');
    }
    await refresh();
  } catch (error) {
    console.error('Could not save picture', error);
    setStatus(error.message || 'Could not save that picture.', true);
    button.disabled = false;
  }
}

sendAllButton.addEventListener('click', async () => {
  if (visibleEntries.length === 0) return;

  sendAllButton.disabled = true;
  setStatus(`Sending ${visibleEntries.length} words to Anki…`);

  let created = 0;
  let duplicates = 0;

  for (const entry of visibleEntries) {
    try {
      const result = await sendToAnki(entry);
      if (result === 'duplicate') duplicates += 1;
      else created += 1;
    } catch (error) {
      console.error('Could not send to Anki', error);
      setStatus(error.message || 'Could not reach Anki.', true);
      sendAllButton.disabled = false;
      return;
    }
  }

  const parts = [];
  if (created) parts.push(`${created} added`);
  if (duplicates) parts.push(`${duplicates} already in Anki`);
  setStatus(parts.length ? `Done: ${parts.join(', ')}.` : 'Nothing to send.');
  sendAllButton.disabled = false;
  await refresh();
});

// ---------------------------------------------------------------------------
// Wiring
// ---------------------------------------------------------------------------

container.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;

  if (button.dataset.action === 'delete') await handleDelete(button);
  if (button.dataset.action === 'edit') {
    const entry = findEntry(button.dataset.id);
    if (entry) openEdit(entry);
  }
  if (button.dataset.action === 'anki') await handleAnki(button);
  if (button.dataset.action === 'picture') await handlePicture(button);
});

searchInput.addEventListener('input', applyFilters);
languageSelect.addEventListener('change', applyFilters);
sortSelect.addEventListener('change', applyFilters);

browser.runtime.onMessage.addListener((message) => {
  if (message?.type === 'motamot:changed') {
    refresh().catch((error) => console.error('Could not refresh library', error));
  }
});

populateLanguages();
refresh().catch((error) => {
  console.error('Could not load library', error);
  setStatus('Could not load your library.', true);
});
