import test from 'node:test';
import assert from 'node:assert/strict';

import { extractFrenchSection, parseFrenchEntry } from '../src/dictionary.js';

const fixture = `== {{langue|fr}} ==
=== {{S|étymologie}} ===
: Du latin cattus.

=== {{S|nom|fr|num=1}} ===
{{fr-rég|ʃa|pron2=ʃɑ}}
'''chat''' {{pron|ʃa|ʃɑ|fr}} {{m}} {{équiv-pour|lang=fr|une femelle|chatte}}
# Mammifère félin domestiqué.

== {{langue|en}} ==
=== {{S|nom|en}} ===
'''chat''' {{pron|tʃæt|en}}
# A conversation.
`;

test('extractFrenchSection stops at the next language', () => {
  const section = extractFrenchSection(fixture);
  assert.match(section, /Mammifère félin/);
  assert.doesNotMatch(section, /A conversation/);
});

test('parseFrenchEntry reads gender, part of speech and pronunciation', () => {
  const result = parseFrenchEntry(fixture, 'chat');
  assert.equal(result.gender, 'm');
  assert.equal(result.genderLabel, 'masculin');
  assert.equal(result.partOfSpeech, 'nom');
  assert.equal(result.pronunciation, 'ʃa');
  assert.equal(result.source, 'fr.wiktionary.org');
  assert.equal(result.license, 'CC BY-SA 4.0');
  assert.equal(result.sourceUrl, 'https://fr.wiktionary.org/wiki/chat');
});

test('parseFrenchEntry handles a feminine adjective', () => {
  const wikitext = `== {{langue|fr}} ==
=== {{S|adjectif|fr}} ===
'''belle''' {{pron|bɛl|fr}} {{f}}
# Qui est beau.
`;
  const result = parseFrenchEntry(wikitext, 'belle');
  assert.equal(result.gender, 'f');
  assert.equal(result.genderLabel, 'féminin');
  assert.equal(result.partOfSpeech, 'adjectif');
});

test('parseFrenchEntry returns null without a French section', () => {
  assert.equal(parseFrenchEntry('== {{langue|en}} ==\n\'chat\'', 'chat'), null);
});
