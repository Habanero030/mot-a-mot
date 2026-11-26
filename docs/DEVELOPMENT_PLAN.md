# Development plan

A phased plan for mot-à-mot. The rule is simple: **finish and test one loop
before adding the next feature.** The first loop is "I can collect a word".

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

## Phase 1.5 — French grammar hints ✅ (current)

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

## Phase 2 — Library management 🚧 started

**Goal:** make the collected library actually usable.

### Work

- ✅ Delete an entry with a two-click confirmation (available in the popup from
  v0.2.1).
- A full library view (options page tab or dedicated `library.html`), not just
  the 8 recent cards.
- Edit a word or sentence.
- Search by word and filter by language.
- Sort by newest, oldest, or alphabetical.
- Popup "View all" link into the library.

### Architecture notes

- Reuse `putEntry()` and `deleteEntry()` in `storage.js`; they already exist in
  the Phase 1 API.
- When a word is edited, recompute `dedupeKey` in `core.js` and let the unique
  index reject a collision with a friendly message.
- Keep rendering in `src/ui/` helpers; do not put save logic into DOM handlers.

### Acceptance criteria

- [ ] Every saved entry is reachable from the library.
- [ ] Editing changes the word/sentence and updates `updatedAt`.
- [ ] Editing to a duplicate is rejected clearly.
- [x] Deleting removes the entry after confirmation (v0.2.1).
- [ ] Search and language filter work together.
- [ ] Tests cover dedupe-key recalculation on edit.

---

## Phase 3 — Image suggestions with human choice

**Goal:** image-first learning, still free and private-by-default.

### Work

1. Define `src/images/provider.js` with a `suggest(word, language)` contract
   returning candidate objects (thumbnail, full URL, source, license, author).
2. Implement one free provider (Wikimedia Commons or Openverse) behind that
   contract. No key, no payment, no AI.
3. Add an "Add a picture" action on an entry that shows up to three suggestions.
4. The learner picks one, picks another, or skips. Only the chosen candidate is
   written to `entry.image` with attribution.
5. Show a graceful text-only state when there is no result or no network.
6. Cache chosen images locally only if the source license allows it; otherwise
   reference the original URL.

### Acceptance criteria

- [ ] Suggestions never overwrite the entry until the learner chooses.
- [ ] The chosen image and its license/attribution are visible in the UI.
- [ ] The entry remains fully usable offline and without an image.
- [ ] No paid service or AI endpoint appears anywhere in the codebase.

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

- Anki export (write a local package the user imports themselves)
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
