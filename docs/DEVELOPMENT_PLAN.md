# Development plan

A phased plan for mot-à-mot. The rule is simple: **finish and test one loop
before adding the next feature.** The first loop is "I can collect a word".

**Latest patch (v0.4.1):** Anki card fronts no longer show IPA, because
pronunciation gives away the word. Conjugated French verbs now put their
infinitive on the answer field (`Back (a single word/phrase)`), read from
Wiktionary's `fr-verbe-flexion` template, with a one-time upgrade for entries
saved by earlier versions.

## Ground rules (agreed decisions)

- Browser: **Firefox first**, standard WebExtensions APIs.
- Languages: **multiple supported**; one active choice, per-entry language stored.
- Images: **suggest automatically, but the learner chooses**. Free, attributed
  sources only. No paid APIs and no AI dependency in the initial version.
- Storage: local IndexedDB. No backend, no account, no sync.
- Code: modular, documented, no build step, runs from a cloned folder.
- Learning philosophy: visual association first, translation not required.

---

## Phase 0 — Repository and skeleton ✅

**Goal:** a runnable extension shell with clear docs.

- `manifest.json` with Firefox metadata and least-necessary permissions
- Shared design system (`styles.css`)
- Background, popup, and options entry pages
- README, architecture notes, this plan, license
- `npm test` and `npm run check` scripts

**Done when:** the extension loads from `about:debugging` and the popup opens.

---

## Phase 1 — Vocabulary collection only ✅ complete

**Goal:** reliably capture a word with its context, and never save it twice.

### Included

1. Context menu item **Add to mot-à-mot** for selected text.
2. Selection capture via a small content script.
3. Surrounding sentence extraction from the nearest block element.
4. Save to IndexedDB with URL, title, language, and timestamps.
5. Language picker on the Options page, persisted in `browser.storage.local`.
6. Popup showing the current language and the 8 most recent words (read-only).
7. Duplicate prevention using a `language:word` unique key.
8. Notifications for saved, duplicate, and empty-selection cases.
9. Unit tests for the pure rules and a manual test checklist.

### Explicitly not included

- Editing or deleting entries
- Full library list, search, or filters
- Image search or selection
- Flashcards or spaced repetition
- Anki export
- AI features

### Acceptance criteria

- [ ] Selecting text and right-clicking shows the menu item.
- [ ] The saved word matches the selected text after whitespace cleanup.
- [ ] The sentence is captured when the selection sits inside a paragraph.
- [ ] The source tab's title and URL are stored.
- [ ] Changing the learning language changes the tag on new entries only.
- [ ] Saving the same word twice in one language shows "already in mot-à-mot"
      and does not create a second row.
- [ ] Saving the same word in a different language creates a second row.
- [ ] `npm test` passes and `npm run check` reports no syntax errors.

See [TESTING.md](TESTING.md) for click-by-click steps.

---

## Phase 1.5 — French grammar hints ✅ complete

**Goal:** automatically show grammatical information without a paid API or AI.

### Included

1. `src/dictionary.js` calls the free French Wiktionary API when a French word
   is saved.
2. A pure wikitext parser extracts gender, part of speech and pronunciation.
3. Results are cached in IndexedDB for 30 days in a separate object store.
4. An Options switch turns lookup on/off; it is on by default.
5. Saved entries carry an optional `dictionary` record with source and license.
6. The popup shows badges such as `masculin`, `nom`, and `/ʃa/`.
7. Unit tests cover the parser with a small wikitext fixture.

### Explicitly not included

- Dictionary support for languages other than French
- Bundled offline dictionary files
- Translations or AI-generated definitions

### Acceptance criteria

- [ ] Saving a French word shows gender/POS badges when Wiktionary has them.
- [ ] Turning lookup off makes no dictionary request.
- [ ] A network failure does not prevent the word from being saved.
- [ ] Repeated saves use the cache instead of calling the API again.
- [ ] Dictionary data is attributed as CC BY-SA 4.0.

---

## Phase 2 — Library management ✅ complete

**Goal:** make the collected library actually usable.

### Included

1. Delete an entry with a two-click confirmation (popup since v0.2.1, library
   since v0.3.0).
2. A full `library.html` page reachable from the popup's **View all** button.
3. Edit a word or its example sentence in a modal dialog.
4. Search across word and sentence; filter by language; sort newest, oldest, or
   alphabetical (`src/filter.js`, pure and unit-tested).
5. `dedupeKey` is recomputed on edit; editing to an existing word is rejected
   with a friendly message instead of an IndexedDB constraint error.
6. Card rendering moved into `src/ui.js` so popup and library share one look.

### Architecture notes

- `putEntry()` and `deleteEntry()` in `storage.js` already existed in the
  Phase 1 API and are now used by both the popup and the library.
- All filtering/sorting lives in a pure module, so the DOM handlers only wire
  events and call storage.
- The edit dialog uses the native `<dialog>` element with `showModal()`.

### Acceptance criteria

- [x] Every saved entry is reachable from the library.
- [x] Editing changes the word/sentence and updates `updatedAt`.
- [x] Editing to a duplicate is rejected clearly.
- [x] Deleting removes the entry after confirmation.
- [x] Search and language filter work together.
- [x] Unit tests cover the filter/sort rules.

---

## Phase 2.5 — AnkiConnect handoff ✅

**Goal:** get words into a real spaced-repetition system quickly, without
building our own reviewer.

### Included

1. `src/anki.js` speaks the free local AnkiConnect API on `127.0.0.1:8765`.
2. A `Send to Anki` button on every card in the popup and library.
3. `Send all shown to Anki` respects the active search and filters.
4. Notes go into a `mot-à-mot` deck. The note type is discovered at send time:
   **3. All-Purpose Card** is preferred, then **Basic**, then other Basic
   variants. `buildFields()` maps our data onto the fields that type actually
   has, so different Anki profiles work without configuration.
5. Tags include `mot-a-mot`, the language, and gender when known.
6. All text is HTML-escaped before being sent, so a page cannot inject markup.
7. Duplicate notes are reported as **In Anki ✓** rather than an error.
8. A closed or missing Anki shows a clear, non-destructive error.

### Explicitly not included

- A built-in review mode (Anki remains the reviewer)
- File-based export (possible later as a fallback)
- Cloud sync or an AnkiWeb account

### Acceptance criteria

- [x] One click sends a word to a running Anki with AnkiConnect installed.
- [x] The deck and note fields are predictable and attributed.
- [x] Nothing leaves the machine except the local loopback request.
- [x] Unit tests cover the pure note builder and HTML escaping.

---

## Phase 3 — Image suggestions with human choice ✅ complete

**Goal:** image-first learning, still free and private-by-default.

### Work

1. `src/picturability.js` answers "can this word be photographed?" with local,
   explainable rules: abstract-word lists, noun endings, and the part of speech
   from Wiktionary. It returns `yes / no / unknown` plus a reason. This is a text
   classifier, not an object detector and not an AI model. A `no` is advice: the
   UI offers **Search anyway** so a wrong guess can always be overridden.
2. `src/images/provider.js` implements `suggest(word, language)` with the
   Wikipedia `pageimages` lead image plus Wikimedia Commons search. Candidates
   carry thumbnail, medium-size URL, original URL, title, author, licence and
   file page. Only bitmap files are accepted. Results are cached for 7 days;
   one failing source does not break the other.
3. `src/image-picker.js` shows up to four candidates in a shared dialog used by
   both popup and library. It returns a choice, a remove request, or `null`.
4. The learner picks one or skips. Only the chosen candidate is written to
   `entry.image`, with `chosenAt`. No suggestion ever overwrites an entry.
5. No result, no network, or a switch turned off all leave the card text-only
   with a friendly message.
6. `src/anki.js` downloads the chosen picture at ~960px with `storeMediaFile`,
   puts it in `Front (Picture)` on All-Purpose cards or the Basic front, and
   adds author/licence credit to the note.
7. A new Options switch turns Wikimedia searches off. The IndexedDB store was
   upgraded to version 3 to hold the short-lived suggestion cache.

### Acceptance criteria

- [x] Suggestions never overwrite the entry until the learner chooses.
- [x] The chosen image and its license/attribution are visible in the UI.
- [x] A word judged abstract can still be searched with one click.
- [x] The entry remains fully usable offline and without an image.
- [x] No paid service or AI endpoint appears anywhere in the codebase.

---

## Phase 4 — Flashcard review

**Goal:** turn the library into an image-first study habit.

- Review session filtered by language.
- Card shows the chosen image first; the word and sentence are revealed on click.
- No translation required; optional "show translation" stays off by default.
- Simple "again / known" tracking with a local field on the entry.
- Session progress stored locally.

### Acceptance criteria

- [ ] A review session can start from any language filter.
- [ ] Image appears before the word.
- [ ] Progress survives closing the popup.
- [ ] No network request is needed to review saved cards.

---

## Later / optional (not scheduled)

- File-based Anki export as a fallback when Anki is not running
- Custom Anki note types (for example a cloze or image-front model)
- Manifest V3 migration for wider browser support
- Chrome/Edge support behind a compatibility check
- Sync between devices, only if users explicitly ask for it
- Translation as an optional add-on, never the default

## Testing strategy by phase

- **Pure rules:** `npm test` with Node's built-in test runner. No browser needed.
- **Syntax:** `npm run check`.
- **Browser flow:** the checklist in [TESTING.md](TESTING.md), repeated for each
  phase before the next one starts.
- **Storage changes:** test upgrade from the previous IndexedDB version before
  merging.

## Definition of done

A phase is done when its acceptance criteria are checked, the manual checklist
has been run in Firefox, the docs match reality, and the next phase's work is
still absent from the code. That last rule is what keeps mot-à-mot easy to
understand.
