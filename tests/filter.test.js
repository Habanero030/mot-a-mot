import test from 'node:test';
import assert from 'node:assert/strict';

import { filterEntries } from '../src/filter.js';

const entries = [
  { id: '1', word: 'chat', sentence: 'Le chat dort.', language: 'fr', createdAt: 300 },
  { id: '2', word: 'chien', sentence: 'Le chien aboie.', language: 'fr', createdAt: 100 },
  { id: '3', word: 'dog', sentence: 'The dog runs.', language: 'en', createdAt: 200 },
];

const ids = (list) => list.map((entry) => entry.id);

test('filterEntries defaults to newest first', () => {
  assert.deepEqual(ids(filterEntries(entries)), ['1', '3', '2']);
});

test('filterEntries can sort oldest first and alphabetically', () => {
  assert.deepEqual(ids(filterEntries(entries, { sort: 'oldest' })), ['2', '3', '1']);
  assert.deepEqual(ids(filterEntries(entries, { sort: 'alpha' })), ['1', '2', '3']);
});

test('filterEntries filters by language', () => {
  assert.deepEqual(ids(filterEntries(entries, { language: 'fr' })), ['1', '2']);
});

test('filterEntries matches the word and sentence, ignoring case', () => {
  assert.deepEqual(ids(filterEntries(entries, { query: 'CHIEN' })), ['2']);
  assert.deepEqual(ids(filterEntries(entries, { query: 'dort' })), ['1']);
});

test('filterEntries requires all query terms', () => {
  assert.deepEqual(ids(filterEntries(entries, { query: 'chien aboie' })), ['2']);
  assert.deepEqual(ids(filterEntries(entries, { query: 'chien dort' })), []);
});

test('filterEntries combines language, query and sort', () => {
  const result = filterEntries(entries, { language: 'fr', query: 'le', sort: 'oldest' });
  assert.deepEqual(ids(result), ['2', '1']);
});

test('filterEntries does not mutate its input', () => {
  const original = ids(entries);
  filterEntries(entries, { sort: 'alpha' });
  assert.deepEqual(ids(entries), original);
});
