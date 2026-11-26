import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildAnkiNote,
  blankWord,
  escapeHtml,
  imageExtension,
  imageFileName,
  imageHtml,
  imageCreditHtml,
  frontGrammarLine,
  answerWord,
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

test('buildAnkiNote puts the word and grammar on the front, but no IPA', () => {
  const note = buildAnkiNote(entry);
  assert.equal(note.deckName, DECK_NAME);
  assert.equal(note.modelName, 'Basic');
  assert.match(note.fields.Front, /chat/);
  assert.match(note.fields.Front, /masculin · nom/);
  assert.doesNotMatch(note.fields.Front, /ʃa/);
});

test('IPA stays on the back where it cannot give away the front', () => {
  const note = buildAnkiNote(entry, '3. All-Purpose Card', ALL_PURPOSE_FIELDS);
  assert.doesNotMatch(note.fields['Front (Definitions, base word, etc.)'], /ʃa/);
  assert.match(
    note.fields['- Extra Info (Pronunciation, personal connections, conjugations, etc)'],
    /\/ʃa\//,
  );
  assert.equal(frontGrammarLine(entry), 'masculin · nom');
});

test('the dictionary form replaces a conjugated verb on the answer side', () => {
  const verbEntry = {
    ...entry,
    word: 'mangeais',
    sentence: 'Je mangeais une pomme.',
    dictionary: { ...entry.dictionary, partOfSpeech: 'verbe', infinitive: 'manger' },
  };
  assert.equal(answerWord(verbEntry), 'manger');
  assert.equal(answerWord(entry), 'chat');

  const note = buildAnkiNote(verbEntry, '3. All-Purpose Card', ALL_PURPOSE_FIELDS);
  assert.equal(note.fields['Back (a single word/phrase, no context)'], 'manger');
  assert.equal(note.fields['Front (Example with word blanked out or missing)'], 'Je ____ une pomme.');
  assert.match(
    note.fields['- Extra Info (Pronunciation, personal connections, conjugations, etc)'],
    /Dictionary form: manger/,
  );

  const basic = buildAnkiNote(verbEntry);
  assert.match(basic.fields.Front, /mangeais/);
  assert.match(basic.fields.Back, /<div class="dword">manger<\/div>/);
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

const pictureEntry = {
  ...entry,
  id: 'abc123def',
  image: {
    title: 'Cat on snow.jpg',
    author: 'Jane Doe',
    license: 'CC BY-SA 4.0',
    descriptionUrl: 'https://commons.wikimedia.org/wiki/File:Cat_on_snow.jpg',
    full: 'https://upload.wikimedia.org/wikipedia/commons/b/b6/Cat_on_snow.jpeg',
    ankiFileName: 'motamot_chat_abc123de.jpg',
  },
};

test('imageFileName is short, ASCII-only and uses the image extension', () => {
  assert.equal(imageExtension('https://x.test/a.JPEG'), 'jpg');
  assert.equal(imageExtension('https://x.test/a.webp'), 'webp');
  assert.equal(imageFileName({ ...pictureEntry, word: 'éléphant' }), 'motamot_elephant_abc123de.jpg');
});

test('imageHtml points at the locally stored Anki media file', () => {
  assert.equal(
    imageHtml(pictureEntry),
    '<img src="motamot_chat_abc123de.jpg" alt="chat">',
  );
  assert.equal(imageHtml(entry), '');
});

test('imageCreditHtml escapes attribution and links the source page', () => {
  const credit = imageCreditHtml(pictureEntry);
  assert.match(credit, /commons\.wikimedia\.org\/wiki\/File:Cat_on_snow\.jpg/);
  assert.match(credit, /Jane Doe/);
  assert.match(credit, /CC BY-SA 4\.0/);
  const unsafe = imageCreditHtml({
    ...pictureEntry,
    image: { ...pictureEntry.image, author: '<script>x</script>' },
  });
  assert.doesNotMatch(unsafe, /<script>/);
});

test('a chosen picture fills the All-Purpose picture field and the Basic front', () => {
  const allPurpose = buildAnkiNote(pictureEntry, '3. All-Purpose Card', ALL_PURPOSE_FIELDS);
  assert.match(allPurpose.fields['Front (Picture)'], /motamot_chat_abc123de\.jpg/);
  assert.match(
    allPurpose.fields['- Extra Info (Pronunciation, personal connections, conjugations, etc)'],
    /Picture:.*Jane Doe/,
  );

  const basic = buildAnkiNote(pictureEntry);
  assert.match(basic.fields.Front, /^<img src="motamot_chat_abc123de\.jpg"/);
  assert.match(basic.fields.Back, /Picture:.*Jane Doe/);
});
