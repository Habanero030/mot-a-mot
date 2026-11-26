# Architecture, in plain language

This document explains *why* mot-à-mot is put together the way it is. You do not
need to know browser internals to read it.

## The one-sentence picture

A small content script reads what you selected, an always-on background page
turns that selection into a vocabulary entry, and IndexedDB keeps the entries on
your device. The popup, options and library pages are just windows onto that
data. When you are ready to study, a small bridge hands words to Anki running on
the same machine.

```text
Webpage  ──selection──>  content.js  ──message──>  background.js
                                                      │
                                   core.js (pure rules)│
                                                      ▼
                                                 storage.js
                                                      │
                                           IndexedDB on this device
                                                      │
                                     popup.js / options.js / library.js read and edit it
                                                       │
                                            anki.js ──HTTP──> AnkiConnect
```

## The moving parts

| File | Job | Why it exists |
| --- | --- | --- |
| `manifest.json` | Tells Firefox what the extension is allowed to do | It is the instruction label on the package |
| `src/content.js` | Reads the selected text and one nearby paragraph | It is the only part that touches the webpage |
| `src/background.js` | Listens for the right-click and coordinates saving | It keeps working after the popup is closed |
| `src/core.js` | Cleans text, finds a sentence, builds a dedupe key | Pure rules, easy to test without a browser |
| `src/dictionary.js` | Asks French Wiktionary for gender/POS/IPA | Optional grammar hints, with a pure parser and local cache |
| `src/filter.js` | Searches, filters and sorts the library | Pure rules, shared by the library page and its tests |
| `src/anki.js` | Builds Anki notes and talks to AnkiConnect | One small local HTTP call, no account or cloud |
| `src/ui.js` | Builds one vocabulary card as DOM | Popup and library share exactly the same card |
| `src/storage.js` | Small IndexedDB helper | Stores entries, lookup cache, and guards against duplicates |
| `src/settings.js` | Stores the chosen learning language | One preference does not need a database |
| `src/popup.js` / `src/options.js` / `src/library.js` | Thin screens | Render data and wire buttons; no business logic |

## What happens when you right-click

1. Firefox shows **Add to mot-à-mot** because the manifest registers a context
   menu item for the `selection` context.
2. The background page asks the content script in that tab for the selection
   and the text of its nearest paragraph-like element.
3. `core.js` cleans the text, pulls out the sentence around the word, and makes
   a dedupe key such as `fr:chat`.
4. The background page reads the current learning language from
   `browser.storage.local`.
5. `storage.js` looks for that key. If it exists, nothing is written and a
   notification says the word is already saved.
6. If the language is French and grammar lookup is enabled, `dictionary.js`
   asks French Wiktionary for the word and extracts gender, part of speech and
   pronunciation. Errors are ignored; the word still saves.
7. The full entry is written to IndexedDB, including the page title, URL,
   timestamp and any grammar record.
8. Any open popup refreshes so the new word appears immediately.

## Important decisions, in plain language

### 1. Why have a background page at all?

The toolbar popup disappears as soon as you click elsewhere. A context menu
click needs something that is still listening. The background page is that
listener. It starts with Firefox and stays alive while the browser runs.

We use a small background **page** (`background.html`) rather than a service
worker because that is the most stable, well-supported shape on Firefox today.
If we later move to Manifest V3, the coordination logic in `background.js` can
stay mostly the same; only the entry point changes.

### 2. Why IndexedDB instead of localStorage?

`localStorage` is like a single notes app where everything is a string.
IndexedDB is like a small filing cabinet: entries are real objects, we can ask
for "all French words" quickly, and we can tell the database "this dedupe key
must be unique". That last rule stops two tabs from saving the same word at the
exact same time.

### 3. Why is the content script so small?

The webpage is an untrusted place: it can have strange markup, heavy scripts,
and its own bugs. The content script therefore does only one job — read text —
and sends plain strings to the background page. All decisions happen in code we
control and can test.

### 4. Why does the dedupe key include the language?

The same letters can mean different things in different languages. `chat` is a
cat in French and a type of conversation in English. If we ignored language,
learning one would silently hide the other. The key is
`<language>:<folded word>`, so the same word in two languages is two valid
entries, while the same word twice in French is one entry.

### 5. Why do entries remember their own language, page, and time?

You will change your learning language over time. If entries only relied on the
current setting, old words would be mislabelled later. So each entry snapshots:

- `word` — the clean selected text
- `sentence` — the surrounding context, when we can find it
- `language` — the language active when it was saved
- `url` and `title` — where you found it
- `createdAt` / `updatedAt` — when it was collected and last changed
- `image` — reserved for the later image phase, currently `null`

### 6. Why are the rules plain functions?

`core.js` does not know about Firefox, IndexedDB, or the DOM. That means we can
test sentence detection and duplicate keys with `node --test` in a fraction of
a second. It also means a future Firefox MV3 migration or a different client
does not require rewriting the learning logic.

### 7. Why a separate library page?

The popup is deliberately tiny: it shows the eight most recent words and one
button per action. A full library deserves room for search, filters, sorting,
and an edit dialog. Rather than cram those into a 372px popup, `library.html`
opens as a normal tab. Both screens use the same `ui.js` card renderer and the
same storage functions, so they cannot drift apart visually or logically.

### 8. Why ask Wiktionary at save time?

You wanted grammar information such as gender without a paid API or AI. The
French Wiktionary API is free, public, and licensed CC BY-SA. We fetch the word
once when it is saved, keep only three small facts, and cache the result for 30
days in IndexedDB. The word parser in `dictionary.js` is a pure function, so we
can test it with a fake wikitext fixture instead of hitting the network.

This does send the selected word to Wikimedia, so it is **opt-out** via Options.
If lookup is off, the extension makes no dictionary request at all. Other
languages are not queried yet; the provider is structured so they can be added
one at a time.

### 9. Why hand words to Anki instead of building our own reviewer?

Spaced repetition is a solved problem, and Anki is excellent at it. Rebuilding
a scheduler inside a browser popup would take a lot of work and still be worse.
So mot-à-mot stays a *collector* and becomes a *feeder*: one local HTTP call to
the free AnkiConnect add-on creates a note in a `mot-à-mot` deck.

The bridge is intentionally small and safe:

- it only ever talks to `127.0.0.1:8765` on your own computer
- note fields are HTML-escaped, so text scraped from a webpage cannot inject
  markup into your cards
- the note type is discovered at send time: `3. All-Purpose Card` is preferred,
  then `Basic`, then other Basic variants. `buildFields()` maps our data onto
  whichever field names that type actually has, so the same code works with
  different people's Anki setups.
- duplicates are detected by Anki and reported as "already in Anki"
- if Anki is closed, nothing is lost — the entry stays in IndexedDB

The note builder is a pure function, so its output is covered by unit tests
without needing Anki installed.

### 10. Why no backend, account, or AI?

Collecting and reviewing words works offline: there is no signup, no API key,
and nothing to pay for. The optional French grammar lookup is the one deliberate
network call, and it can be switched off. Image suggestions will also come from
free, attributed sources rather than a paid model. Keeping those decisions
explicit now stops the project from accidentally depending on a service we
cannot sustain.

## How multiple languages fit

There are two levels:

- **Active language** — one value in `browser.storage.local`. It decides how
  new words are tagged.
- **Entry language** — stored on each word forever.

You can study French today, switch to Spanish tomorrow, and keep both libraries
intact. The library's language filter already uses this stored value, so no data
migration is needed.

## Where images will fit later

Your decision is: **suggest pictures automatically, but let me choose.** We will
implement that without changing the shape of saved entries.

The plan:

1. Add an image provider interface, for example `src/images/provider.js`, with a
   single method like `suggest(word, language) -> Array<ImageCandidate>`.
2. A first implementation will query a free, credited source such as Wikimedia
   Commons or Openverse. No key, no payment, no AI.
3. The UI will show three candidates. You pick one, or skip.
4. The chosen candidate is stored in the existing `image` field:

   ```js
   image: {
     url: 'https://…',
     thumbnailUrl: 'https://…',
     source: 'wikimedia',
     license: 'CC BY-SA 4.0',
     author: 'Photographer Name',
     chosenByUser: true
   }
   ```

5. If no suggestion is available, the entry still works and stays text-only.

Nothing in this phase calls an image service. The `image: null` field is simply
a reserved seat at the table.

## What we deliberately left out

- No image suggestions yet
- No built-in review mode (Anki is the reviewer)
- No file-based Anki export (possible fallback later)
- No AI or translation calls
- No account, sync, or server
- No build tooling or framework

Each of these has a place in the [development plan](DEVELOPMENT_PLAN.md), but
only after the collection loop is tested and trusted.

## Changing things safely

- Change text rules in `src/core.js` and add a test in `tests/core.test.js`.
- Change storage shape only with a new IndexedDB version and an upgrade step.
- Keep UI files thin; put decisions in core modules so they remain testable.
- Run `npm test` and `npm run check` before committing.
