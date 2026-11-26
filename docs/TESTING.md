# Testing checklist

Run this in Firefox after loading `manifest.json` with
`about:debugging#/runtime/this-firefox`. Repeat the relevant sections after
each phase.

## Automated checks

```sh
npm test
npm run check
```

`npm test` covers text cleanup, sentence extraction, dedupe keys, and entry
building. `npm run check` parses every JavaScript file. Neither needs a browser.

## Phase 1: collection

### Setup

1. Load the extension temporarily.
2. Open the toolbar popup, then **Options**.
3. Choose a language, for example **Français — French**.
4. Confirm the status says "Saved. New words will be tagged as FR."

### Save one word

5. Visit a French article, for example a Wikipedia page.
6. Select a word inside a sentence.
7. Right-click the selection and confirm **Add to mot-à-mot** appears.
8. Click it. A notification should say the word was saved.
9. Open the popup. The word should appear under **Recently saved** with its
   sentence, language code, source title, and date.

### Sentence capture

10. Save a word from a long paragraph. The popup card should show the sentence,
    not the whole paragraph.
11. Save a word from a heading or a site with unusual markup. If no sentence is
    found, the card simply shows no sentence — the word still saves.

### Duplicates

12. Save the same word again with different capitalisation or extra spaces.
13. Expected: notification says it is already in mot-à-mot, and the popup count
    does not increase.
14. Change the learning language to **Español — Spanish**.
15. Save the same letters again. Expected: this is a new entry because the
    language is different.

### Metadata

16. Check that the popup card's source title matches the page you were on.
17. Confirm the current language in the popup matches the Options choice.

### Empty selection

18. Right-click a blank part of a page. The menu item should not appear because
    it is registered only for `selection`.

### Failure case

19. Try saving on a `about:` page or PDF viewer where no content script runs.
    Expected: the word from the context menu still saves, with no sentence.

## Phase 1.5: French grammar lookup

### On

20. In Options, confirm **Look up French grammar automatically** is checked.
21. Save a known French noun such as `chat`. Expected badges: `masculin`, `nom`,
    and `/ʃa/`.
22. Save a known feminine adjective such as `belle`. Expected `féminin`,
    `adjectif`, and `/bɛl/`.
23. Save the same word again in French. It should be a duplicate (no new API
    request needed because it was already cached).

### Off

24. Uncheck the grammar option.
25. Save a different French word. Expected: no grammar badges appear.
26. Check the browser's Network panel if you want to confirm no Wiktionary
    request was made.

### Failure case

27. Temporarily go offline, then save a new French word. Expected: the word
    still saves, without grammar badges.

### Attribution

28. Confirm the Options page links to the CC BY-SA 4.0 license.

## Phase 2: library (when implemented)

- [ ] Every saved word is visible in the full library.
- [ ] Edit a word and see the change everywhere.
- [ ] Try editing to an existing word and see a clear duplicate message.
- [x] Delete a word with the two-click confirmation and see it disappear (v0.2.1).
- [ ] Search plus language filter return the expected subset.

## Phase 3: images (when implemented)

- [ ] Suggestions appear without changing the entry.
- [ ] Choosing a suggestion stores image, source, and license.
- [ ] Skipping leaves `image` as `null`.
- [ ] Reviewing offline still works.

## Reporting a bug

Include the Firefox version, the page URL (if public), the selected word, the
learning language, and what you expected versus what happened. If the console
shows an error, copy it from the background page console in `about:debugging`.
