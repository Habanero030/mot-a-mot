/**
 * Background page: the always-on coordinator.
 *
 * The popup can close, but the background page keeps listening for the context
 * menu click. It asks the content script for the selection context, builds an
 * entry with the pure rules, and saves it to IndexedDB.
 */
import { buildEntry } from './core.js';
import { addEntry, getAllEntries, getByDedupeKey, putEntry } from './storage.js';
import {
  getLearningLanguage,
  isDictionaryLookupEnabled,
  markInfinitiveMigrationDone,
  wasInfinitiveMigrationDone,
} from './settings.js';
import { lookup } from './dictionary.js';

const MENU_ID = 'add-to-mot-a-mot';
const SELECTION_MESSAGE = 'motamot:get-selection';
const CHANGE_MESSAGE = 'motamot:changed';

async function setupMenu() {
  await browser.contextMenus.removeAll();
  browser.contextMenus.create({
    id: MENU_ID,
    title: 'Add to mot-à-mot',
    contexts: ['selection'],
  });
}

/**
 * One-time upgrade for verb cards saved before infinitive extraction existed.
 * Old cached grammar records did not contain `infinitive`, so we look those
 * verbs up again. A failure here is harmless: the entry keeps its old record.
 */
async function refreshVerbInfinitives() {
  if (await wasInfinitiveMigrationDone()) return;
  if (!(await isDictionaryLookupEnabled())) return; // retry when grammar lookup is back on

  const entries = await getAllEntries();
  for (const entry of entries) {
    if (entry.dictionary?.partOfSpeech !== 'verbe' || entry.dictionary.infinitive) continue;
    const fresh = await lookup(entry.word, entry.language);
    if (fresh?.infinitive) await putEntry({ ...entry, dictionary: fresh });
  }
  await markInfinitiveMigrationDone();
}

function startBackground() {
  setupMenu().catch((error) => console.error('Could not set up context menu', error));
  refreshVerbInfinitives().catch((error) =>
    console.debug('Could not refresh verb infinitives', error),
  );
}

browser.runtime.onInstalled.addListener(startBackground);
browser.runtime.onStartup.addListener(startBackground);

function notify(message) {
  try {
    browser.notifications.create({
      type: 'basic',
      title: 'mot-à-mot',
      message,
    });
  } catch (error) {
    // Notifications are helpful but not essential; never block a save for them.
    console.warn('Could not show notification', error);
  }
}

function broadcast(reason) {
  browser.runtime
    .sendMessage({ type: CHANGE_MESSAGE, reason })
    .catch(() => {
      // No popup or options page open. That is fine.
    });
}

async function captureFromTab(tabId, fallbackText) {
  const captured = {
    selectionText: fallbackText || '',
    contextText: '',
    url: '',
    title: '',
  };

  try {
    const response = await browser.tabs.sendMessage(tabId, { type: SELECTION_MESSAGE });
    if (response?.selectionText) captured.selectionText = response.selectionText;
    captured.contextText = response?.contextText || '';
  } catch (error) {
    // Some pages (PDF viewers, about: pages) have no content script. The
    // selection text from the context menu still gives us a usable entry.
    console.debug('No selection context available', error);
  }

  return captured;
}

browser.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== MENU_ID) return;

  const tabId = tab?.id;
  const captured = tabId
    ? await captureFromTab(tabId, info.selectionText)
    : { selectionText: info.selectionText || '', contextText: '', url: '', title: '' };

  captured.url = info.pageUrl || tab?.url || captured.url || '';
  captured.title = tab?.title || '';

  const language = await getLearningLanguage();
  const entry = buildEntry(captured, language);

  if (!entry.word) {
    notify('Select a word or phrase first, then try again.');
    return;
  }

  const existing = await getByDedupeKey(entry.dedupeKey);
  if (existing) {
    notify(`“${entry.word}” is already in mot-à-mot.`);
    broadcast('duplicate');
    return;
  }

  // French grammar hints come from French Wiktionary. A failed lookup never
  // blocks saving the word itself.
  if (entry.language === 'fr' && (await isDictionaryLookupEnabled())) {
    entry.dictionary = await lookup(entry.word, 'fr');
  }

  try {
    await addEntry(entry);
    notify(`Saved “${entry.word}” to mot-à-mot.`);
    broadcast('saved');
  } catch (error) {
    // The unique IndexedDB index is the final guard against duplicates.
    if (error && error.name === 'ConstraintError') {
      notify(`“${entry.word}” is already in mot-à-mot.`);
      broadcast('duplicate');
      return;
    }
    notify('Could not save this word. Please try again.');
    console.error('Failed to save entry', error);
  }
});
