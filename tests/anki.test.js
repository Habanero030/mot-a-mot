import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildAnkiNote,
  blankWord,
  escapeHtml,
  pickModelName,
  DECK_NAME,
} from '../src/anki.js';

const entry = {
  id: 'abc',
  word: 'chat',
  sentence: 'Le chat dort.',
  language: 'fr',
  title: 'Chat — Wikipédia',
  url: 'https://fr.wikipedia.org/wiki/Chat',
  createdAt: 1000,
  dictionary: {
    gender: 'm',
    genderLabel: 'masculin',
    partOfSpeech: 'nom',
    pronunciation: 'ʃa',
    source: 'fr.wiktionary.org',
    license: 'CC BY-SA 4.0',
  },
};

test('buildAnkiNote puts the word and grammar on the front', () => {
  const note = buildAnkiNote(entry);
  assert.equal(note.deckName, DECK_NAME);
  assert.equal(note.modelName, 'Basic');
  assert.match(note.fields.Front, /chat/);
  assert.match(note.fields.Front, /masculin · nom · \/ʃa\//);
});

test('buildAnkiNote puts sentence, source and credit on the back', () => {
  const back = buildAnkiNote(entry).fields.Back;
  assert.match(back, /Le chat dort\./);
  assert.match(back, /fr\.wikipedia\.org\/wiki\/Chat/);
  assert.match(back, /Chat — Wikipédia/);
  assert.match(back, /CC BY-SA 4\.0/);
});

test('buildAnkiNote tags language and gender', () => {
  const tags = buildAnkiNote(entry).tags;
  assert.deepEqual(tags, ['mot-a-mot', 'fr', 'gender-m']);
});

test('buildAnkiNote works without grammar data', () => {
  const note = buildAnkiNote({ ...entry, dictionary: null });
  assert.doesNotMatch(note.fields.Front, /masculin/);
  assert.deepEqual(note.tags, ['mot-a-mot', 'fr']);
});

test('escapeHtml prevents injected markup', () => {
  assert.equal(escapeHtml('<b>&"\'</b>'), '&lt;b&gt;&amp;&quot;&#39;&lt;/b&gt;');
});

test('buildAnkiNote escapes values from web pages', () => {
  const note = buildAnkiNote({ ...entry, word: '<img src=x>', title: 'A & B' });
  assert.match(note.fields.Front, /&lt;img src=x&gt;/);
  assert.doesNotMatch(note.fields.Front, /<img/);
  assert.match(note.fields.Back, /A &amp; B/);
});

test('pickModelName prefers the All-Purpose card, then Basic', () => {
  assert.equal(pickModelName(['Basic', '3. All-Purpose Card']), '3. All-Purpose Card');
  assert.equal(pickModelName(['Cloze', 'Basic']), 'Basic');
  assert.equal(pickModelName(['Cloze', 'Basic-d4154']), 'Basic-d4154');
  assert.equal(pickModelName([]), null);
});

test('blankWord replaces the target word with a blank', () => {
  assert.equal(blankWord('Le chat dort.', 'chat'), 'Le ____ dort.');
  assert.equal(blankWord('Le chat dort.', 'CHAT'), 'Le ____ dort.');
  assert.equal(blankWord('', 'chat'), '');
});

const ALL_PURPOSE_FIELDS = [
  'Front (Example with word blanked out or missing)',
  'Front (Picture)',
  'Front (Definitions, base word, etc.)',
  'Back (a single word/phrase, no context)',
  '- The full sentence (no words blanked out)',
  '- Extra Info (Pronunciation, personal connections, conjugations, etc)',
  '• Make 2 cards? (y = yes, blank = no)',
  '• Test Spelling (Insert sound file/pronunciation here to test, leave blank otherwise)',
  '(Copy and paste area)',
];

test('buildAnkiNote fills the All-Purpose card fields', () => {
  const note = buildAnkiNote(entry, '3. All-Purpose Card', ALL_PURPOSE_FIELDS);
  assert.equal(note.modelName, '3. All-Purpose Card');
  assert.equal(note.fields['Front (Example with word blanked out or missing)'], 'Le ____ dort.');
  assert.equal(note.fields['Back (a single word/phrase, no context)'], 'chat');
  assert.equal(note.fields['- The full sentence (no words blanked out)'], 'Le chat dort.');
  assert.match(note.fields['Front (Definitions, base word, etc.)'], /masculin · nom/);
  assert.match(
    note.fields['- Extra Info (Pronunciation, personal connections, conjugations, etc)'],
    /CC BY-SA 4\.0/,
  );
  assert.equal(note.fields['Front (Picture)'], '');
});
