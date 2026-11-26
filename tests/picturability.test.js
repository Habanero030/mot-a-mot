import test from 'node:test';
import assert from 'node:assert/strict';

import { classifyPicturability } from '../src/picturability.js';

test('clearly abstract words are flagged in several languages', () => {
  assert.equal(classifyPicturability('abstraction', 'fr').value, 'no');
  assert.equal(classifyPicturability('liberté', 'fr').value, 'no');
  assert.equal(classifyPicturability('freedom', 'en').value, 'no');
  assert.equal(classifyPicturability('Freiheit', 'de').value, 'no');
  assert.equal(classifyPicturability('libertad', 'es').value, 'no');
  assert.match(classifyPicturability('abstraction', 'fr').reason, /abstract idea/i);
});

test('concrete nouns pass, including ones with abstract-looking endings', () => {
  assert.equal(classifyPicturability('chat', 'fr', { partOfSpeech: 'nom' }).value, 'yes');
  assert.equal(classifyPicturability('nation', 'fr', { partOfSpeech: 'nom' }).value, 'yes');
  assert.equal(classifyPicturability('cat', 'en', { partOfSpeech: 'noun' }).value, 'yes');
});

test('function words and adverbs are flagged', () => {
  assert.equal(classifyPicturability('doucement', 'fr', { partOfSpeech: 'adverbe' }).value, 'no');
  assert.equal(classifyPicturability('dans', 'fr', { partOfSpeech: 'préposition' }).value, 'no');
  assert.equal(classifyPicturability('quickly', 'en', { partOfSpeech: 'adverb' }).value, 'no');
});

test('abstract endings work without dictionary data', () => {
  assert.equal(classifyPicturability('gentillesse', 'fr').value, 'no');
  assert.equal(classifyPicturability('créativité', 'fr').value, 'no');
  assert.equal(classifyPicturability('happiness', 'en').value, 'no');
  assert.equal(classifyPicturability('счастье', 'ru').value, 'no');
});

test('uncertain words are never blocked', () => {
  const result = classifyPicturability('licorne', 'fr');
  assert.equal(result.value, 'unknown');
  assert.match(result.reason, /still look/i);
  assert.equal(classifyPicturability('', 'fr').value, 'unknown');
});

test('a known concrete word beats a suffix rule', () => {
  const result = classifyPicturability('station', 'fr');
  assert.equal(result.value, 'yes');
});

test('the verdict always carries a human-readable reason', () => {
  for (const word of ['chat', 'abstraction', 'licorne']) {
    assert.ok(classifyPicturability(word, 'fr').reason.length > 5);
  }
});
