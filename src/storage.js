/**
 * A tiny IndexedDB wrapper. No external library, no backend.
 *
 * IndexedDB is used instead of localStorage because entries are objects, we
 * want indexes (language, date), and we want a unique index to make duplicates
 * impossible even if two tabs save at the same moment.
 */

const DB_NAME = 'mot-a-mot';
const DB_VERSION = 3;
const STORE = 'entries';
const DICTIONARY_STORE = 'dictionary';
const IMAGE_STORE = 'images';

let dbPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: 'id' });
        store.createIndex('byDedupeKey', 'dedupeKey', { unique: true });
        store.createIndex('byLanguage', 'language', { unique: false });
        store.createIndex('byCreatedAt', 'createdAt', { unique: false });
      }

      // Added in version 2 for Wiktionary lookup results.
      if (!db.objectStoreNames.contains(DICTIONARY_STORE)) {
        db.createObjectStore(DICTIONARY_STORE, { keyPath: 'key' });
      }

      // Added in version 3 for short-lived image suggestion results.
      if (!db.objectStoreNames.contains(IMAGE_STORE)) {
        db.createObjectStore(IMAGE_STORE, { keyPath: 'key' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('IndexedDB upgrade blocked by another tab.'));
  });

  return dbPromise;
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transactionDone(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

export async function addEntry(entry) {
  const db = await openDb();
  const transaction = db.transaction(STORE, 'readwrite');
  transaction.objectStore(STORE).add(entry);
  await transactionDone(transaction);
  return entry;
}

export async function getByDedupeKey(key) {
  const db = await openDb();
  const transaction = db.transaction(STORE, 'readonly');
  const request = transaction.objectStore(STORE).index('byDedupeKey').get(key);
  return (await requestResult(request)) ?? null;
}

export async function getEntry(id) {
  const db = await openDb();
  const transaction = db.transaction(STORE, 'readonly');
  const request = transaction.objectStore(STORE).get(id);
  return (await requestResult(request)) ?? null;
}

export async function getAllEntries() {
  const db = await openDb();
  const transaction = db.transaction(STORE, 'readonly');
  const request = transaction.objectStore(STORE).getAll();
  const entries = (await requestResult(request)) ?? [];
  return entries.sort((a, b) => b.createdAt - a.createdAt);
}

/** Used by the editing screens in Phase 2; included now for a stable API. */
export async function putEntry(entry) {
  const db = await openDb();
  const transaction = db.transaction(STORE, 'readwrite');
  transaction.objectStore(STORE).put({ ...entry, updatedAt: Date.now() });
  await transactionDone(transaction);
  return entry;
}

/** Used by the library screens in Phase 2; included now for a stable API. */
export async function deleteEntry(id) {
  const db = await openDb();
  const transaction = db.transaction(STORE, 'readwrite');
  transaction.objectStore(STORE).delete(id);
  await transactionDone(transaction);
  return id;
}

export async function getDictionaryCache(key) {
  const db = await openDb();
  const transaction = db.transaction(DICTIONARY_STORE, 'readonly');
  const request = transaction.objectStore(DICTIONARY_STORE).get(key);
  return (await requestResult(request)) ?? null;
}

export async function setDictionaryCache(key, value) {
  const db = await openDb();
  const transaction = db.transaction(DICTIONARY_STORE, 'readwrite');
  transaction.objectStore(DICTIONARY_STORE).put({
    key,
    value,
    fetchedAt: Date.now(),
  });
  await transactionDone(transaction);
  return value;
}

export async function getImageCache(key) {
  const db = await openDb();
  const transaction = db.transaction(IMAGE_STORE, 'readonly');
  const request = transaction.objectStore(IMAGE_STORE).get(key);
  return (await requestResult(request)) ?? null;
}

export async function setImageCache(key, value) {
  const db = await openDb();
  const transaction = db.transaction(IMAGE_STORE, 'readwrite');
  transaction.objectStore(IMAGE_STORE).put({
    key,
    value,
    fetchedAt: Date.now(),
  });
  await transactionDone(transaction);
  return value;
}
