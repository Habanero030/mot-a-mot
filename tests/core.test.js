import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildEntry,
  extractSentence,
  fold,
  makeDedupeKey,
  normalizeText,
} from '../src/core.js';

test('normalizeText collapses whitespace and non-breaking spaces', () => {
  assert.equal(normalizeText('  bonjour\u00a0le   monde  '), 'bonjour le monde');
  assert.equal(normalizeText(''), '');
});

test('fold lowercases using the learning language', () => {
  assert.equal(fold('ÉTÉ', 'fr'), 'été');
  assert.equal(fold('  Café  ', 'fr'), 'café');
});

test('dedupe key ignores case and spacing but includes language', () => {
  assert.equal(makeDedupeKey('Café', 'fr'), makeDedupeKey('  café ', 'fr'));
  assert.notEqual(makeDedupeKey('chat', 'fr'), makeDedupeKey('chat', 'en'));
});

test('extractSentence returns the sentence containing the selection', () => {
  const context = 'Première phrase. Le chat dort sur le canapé. Deuxième phrase.';
  assert.equal(extractSentence(context, 'chat'), 'Le chat dort sur le canapé.');
});

test('extractSentence handles a selection at the very beginning', () => {
  assert.equal(extractSentence('Hello world. More text.', 'Hello'), 'Hello world.');
});

test('extractSentence falls back to the context when the selection is missing', () => {
  assert.equal(extractSentence('Some paragraph text.', 'absent'), 'Some paragraph text.');
});

test('buildEntry captures metadata and reserves the image field', () => {
  const entry = buildEntry(
    {
      selectionText: '  naissance  ',
      contextText: 'Une naissance. Elle sourit.',
      url: 'https://example.com/article',
      title: '  Un article  ',
    },
    'fr',
    { now: 1234, makeId: () => 'fixed-id' },
  );

  assert.deepEqual(entry, {
    id: 'fixed-id',
    word: 'naissance',
    sentence: 'Une naissance.',
    language: 'fr',
    url: 'https://example.com/article',
    title: 'Un article',
    dedupeKey: 'fr:naissance',
    createdAt: 1234,
    updatedAt: 1234,
    dictionary: null,
    image: null,
  });
});

test('the same word saved twice in the same language produces one key', () => {
  const first = buildEntry({ selectionText: 'Maison' }, 'fr', { makeId: () => 'a' });
  const second = buildEntry({ selectionText: '  maison  ' }, 'fr', { makeId: () => 'b' });
  assert.equal(first.dedupeKey, second.dedupeKey);
});
