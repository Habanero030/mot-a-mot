import { deleteEntry, getAllEntries, putEntry } from './storage.js';
import { getLearningLanguage } from './settings.js';
import { getLanguage } from './languages.js';
import { createEntryCard } from './ui.js';
import { sendToAnki } from './anki.js';
import { pickImage } from './image-picker.js';

const $ = (selector) => document.querySelector(selector);

let currentEntries = [];
let pendingDeleteId = null;
let pendingResetTimer = null;

async function render() {
  const [languageCode, entries] = await Promise.all([
    getLearningLanguage(),
    getAllEntries(),
  ]);

  currentEntries = entries;
  const language = getLanguage(languageCode);
  $('#language-label').textContent = language
    ? `${language.native} · ${language.label}`
    : languageCode;

  $('#count').textContent = String(entries.length);

  const container = $('#entries');
  container.replaceChildren(...entries.slice(0, 8).map((entry) => createEntryCard(entry)));
  $('#empty').hidden = entries.length > 0;
}

function safeRender() {
  render().catch((error) => console.error('Could not render popup', error));
}

function setStatus(message, isError = false) {
  const status = $('#status');
  status.textContent = message;
  status.classList.toggle('is-error', isError);
}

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
    browser.runtime
      .sendMessage({ type: 'motamot:changed', reason: 'deleted' })
      .catch(() => {});
    setStatus('Word deleted.');
    safeRender();
  } catch (error) {
    console.error('Could not delete entry', error);
    button.disabled = false;
    resetDeleteButton(button);
    setStatus('Could not delete that word.', true);
  }
}

async function handleAnki(button) {
  const entry = currentEntries.find((item) => item.id === button.dataset.id);
  if (!entry) return;

  button.disabled = true;
  button.textContent = 'Sending…';
  setStatus('Sending to Anki…');

  try {
    const result = await sendToAnki(entry);
    setStatus(
      result === 'duplicate'
        ? `“${entry.word}” was already in Anki.`
        : `“${entry.word}” sent to Anki.`,
    );
    button.textContent = result === 'duplicate' ? 'In Anki ✓' : 'Sent ✓';
  } catch (error) {
    console.error('Could not send to Anki', error);
    setStatus(error.message || 'Could not reach Anki.', true);
    button.textContent = 'Retry';
  } finally {
    button.disabled = false;
  }
}

async function handlePicture(button) {
  const entry = currentEntries.find((item) => item.id === button.dataset.id);
  if (!entry) return;

  button.disabled = true;
  const originalLabel = button.textContent;
  button.textContent = 'Pictures…';

  try {
    const choice = await pickImage(entry);
    if (choice?.remove) {
      await putEntry({ ...entry, image: null });
      setStatus('Picture removed.');
    } else if (choice) {
      await putEntry({ ...entry, image: { ...choice, chosenAt: Date.now() } });
      setStatus('Picture saved. Send it to Anki whenever you like.');
    }
    safeRender();
  } catch (error) {
    console.error('Could not save picture', error);
    setStatus(error.message || 'Could not save that picture.', true);
  } finally {
    button.disabled = false;
    button.textContent = originalLabel;
  }
}

$('#entries').addEventListener('click', async (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;

  if (button.dataset.action === 'delete') await handleDelete(button);
  if (button.dataset.action === 'anki') await handleAnki(button);
  if (button.dataset.action === 'picture') await handlePicture(button);
});

function openOptions() {
  browser.runtime.openOptionsPage();
}

function openLibrary() {
  browser.tabs.create({ url: browser.runtime.getURL('library.html') });
}

$('#open-options').addEventListener('click', openOptions);
$('#open-options-footer').addEventListener('click', openOptions);
$('#open-library').addEventListener('click', openLibrary);

browser.runtime.onMessage.addListener((message) => {
  if (message?.type === 'motamot:changed') safeRender();
});

safeRender();
