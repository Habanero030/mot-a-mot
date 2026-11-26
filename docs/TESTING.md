# Testing checklist

Run this in Firefox after loading `manifest.json` with
`about:debugging#/runtime/this-firefox`. Repeat the relevant sections after
each phase.

## Automated checks

```sh
npm test
npm run check
```

`npm test` covers text cleanup, sentence extraction, dedupe keys, entry
building, the Wiktionary parser, library filtering/sorting, Anki note building
and HTML escaping. `npm run check` parses every JavaScript file. Neither needs a
browser.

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

## Phase 2: library

### Full view and filters

29. Click **View all** in the popup footer. Expected: a full library tab opens
    with every saved word.
30. Type part of a word or sentence in **Search**. Expected: only matching cards
    remain, and the summary shows "N of M words".
31. Choose a language in **Language**. Expected: search and language filter work
    together.
32. Try **Sort**: Newest first, Oldest first, and A → Z. Expected: the order
    changes accordingly.

### Edit

33. Click **Edit** on a card. Expected: a dialog opens with the current word and
    sentence.
34. Change both fields and save. Expected: the card updates in the library and
    in the popup.
35. Edit a word so that it equals another word in the same language. Expected: a
    clear "already in your library" message, and no change is made.
36. Click **Cancel**. Expected: nothing changes.

### Delete

37. Click **Delete** once. Expected: the button changes to **Sure?**
38. Wait four seconds. Expected: it changes back to **Delete**.
39. Click **Delete** twice quickly. Expected: the entry disappears from the
    library and the popup.

## Phase 2.5: AnkiConnect

### Setup

40. Install Anki and the AnkiConnect add-on (code `2055492159`), then restart
    Anki and leave it open.
41. Click **Send to Anki** on a card. Expected status: "sent to Anki".
42. In Anki, confirm a deck named **mot-à-mot** exists. The note uses
    **3. All-Purpose Card** if that type is in your profile:
    - `Front (Example with word blanked out)` shows the sentence with `____`
    - `Front (Definitions, base word, etc.)` shows grammar badges **without IPA**
    - `Back (a single word/phrase)` shows the word, or the infinitive for a
      conjugated French verb
    - `Full sentence` shows the unmodified sentence
    - `Extra Info` shows IPA, the dictionary form when different, the source
      link and Wiktionary credit
    - Tags include `mot-a-mot`, the language, and possibly `gender-m`
    If that type is absent, a **Basic** note with the same information is used.

### French verbs and pronunciation

42a. Save a conjugated French verb such as `mangeais` with grammar lookup on.
     Expected: the card's grammar data includes `infinitive: manger`.
42b. Send it to Anki. Expected: `Back (a single word/phrase)` reads `manger`, the
     front blank sentence reads `Je ____ une pomme.`, and IPA appears only in
     `Extra Info`, never on the front.
42c. Reload the extension. Expected: a verb saved before this version is upgraded
     automatically and its Anki answer now shows the infinitive.

### Duplicates

43. Click **Send to Anki** for the same word again. Expected: "was already in
    Anki" and the button reads **In Anki ✓**. No second note is created.

### Bulk send

44. Filter the library down to a few words and click **Send all shown to Anki**.
    Expected: a summary of added vs. already-present words.

### Failure case

45. Close Anki and click **Send to Anki**. Expected: a friendly error, the word
    stays in the library, and the button can be retried.

## Phase 3: pictures

### Deciding what can be pictured

46. On a saved concrete word such as `chat`, click **Add picture**. Expected:
    thumbnails appear immediately, starting with the Wikipedia lead image.
47. On a saved abstract word such as `abstraction`, click **Add picture**.
    Expected: an explanation that it is an abstract idea and a **Search anyway**
    button, with no automatic request until you click it.
48. Click **Search anyway**. Expected: candidates appear and nothing has been
    written to the entry yet.

### Choosing

49. Hover a thumbnail. Expected: a tooltip with its title, author and licence.
50. Click a thumbnail. Expected: the card shows the picture with a small
    author/licence credit, and the status says the picture was saved.
51. Reopen **Change picture** and choose another. Expected: the new image
    replaces the old one.
52. Reopen **Change picture** and click **Remove picture**. Expected: the card
    returns to text-only.
53. Click **Skip**. Expected: the entry is unchanged.

### Anki with a picture

54. With Anki running, click **Send to Anki** on a card with a picture.
    Expected: `Front (Picture)` shows the image (or the Basic front does), and
    the credit line names the author and licence.
55. In Anki's media folder, confirm a `motamot_*.jpg` file was added.

### Failure and privacy cases

56. Switch picture search off in Options, then click **Add picture**. Expected:
    a message explaining that search is off, with no Wikimedia request.
57. Go offline and click **Add picture** on a concrete word. Expected: a friendly
    "No pictures found" or network message; the word remains intact.
58. Click **Add picture** twice for the same word. Expected: the second opening
    is fast because results are cached locally.

## Reporting a bug

Include the Firefox version, the page URL (if public), the selected word, the
learning language, and what you expected versus what happened. If the console
shows an error, copy it from the background page console in `about:debugging`.
