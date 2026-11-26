import { getAllEntries } from './storage.js';
import { getLearningLanguage } from './settings.js';
import { getLanguage } from './languages.js';

const $ = (selector) => document.querySelector(selector);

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

function makeCard(entry) {
  const card = document.createElement('article');
  card.className = 'card';

  const word = document.createElement('div');
  word.className = 'card-word';
  word.textContent = entry.word;
  card.append(word);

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
  return card;
}

async function render() {
  const [languageCode, entries] = await Promise.all([
    getLearningLanguage(),
    getAllEntries(),
  ]);

  const language = getLanguage(languageCode);
  $('#language-label').textContent = language
    ? `${language.native} · ${language.label}`
    : languageCode;

  $('#count').textContent = String(entries.length);

  const container = $('#entries');
  container.replaceChildren(...entries.slice(0, 8).map(makeCard));
  $('#empty').hidden = entries.length > 0;
}

function openOptions() {
  browser.runtime.openOptionsPage();
}

$('#open-options').addEventListener('click', openOptions);
$('#open-options-footer').addEventListener('click', openOptions);

function safeRender() {
  render().catch((error) => console.error('Could not render popup', error));
}

browser.runtime.onMessage.addListener((message) => {
  if (message?.type === 'motamot:changed') safeRender();
});

safeRender();
