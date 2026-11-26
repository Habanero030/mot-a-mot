import test from 'node:test';
import assert from 'node:assert/strict';

import {
  extractFrenchSection,
  extractFrenchInfinitive,
  parseFrenchEntry,
} from '../src/dictionary.js';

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

test('extractFrenchInfinitive ignores named template parameters', () => {
  assert.equal(extractFrenchInfinitive('{{fr-verbe-flexion|manger|ind.i.1s=oui}}'), 'manger');
  assert.equal(extractFrenchInfinitive('{{fr-verbe-flexion|grp=3|aller|pp=oui}}'), 'aller');
  assert.equal(extractFrenchInfinitive('{{fr-verbe-flexion|grp=3|ppr=oui|être}}'), 'être');
  assert.equal(extractFrenchInfinitive('{{fr-verbe-flexion|verbe=faire|ind.ps.3s=oui}}'), 'faire');
  assert.equal(extractFrenchInfinitive(''), null);
});

test('parseFrenchEntry records the infinitive for a conjugated verb', () => {
  const wikitext = `== {{langue|fr}} ==
=== {{S|verbe|fr|flexion}} ===
{{fr-verbe-flexion|manger|ind.i.1s=oui}}
'''mangeais''' {{pron|mɑ̃.ʒɛ|fr}}
# Première personne du singulier de l’imparfait de ''[[manger]]''.
`;
  const result = parseFrenchEntry(wikitext, 'mangeais');
  assert.equal(result.partOfSpeech, 'verbe');
  assert.equal(result.pronunciation, 'mɑ̃.ʒɛ');
  assert.equal(result.infinitive, 'manger');
});

test('nouns have no infinitive', () => {
  assert.equal(parseFrenchEntry(fixture, 'chat').infinitive, null);
});
