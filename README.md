# mot-à-mot

> Collect words while you read. Learn them by seeing, not translating.

`mot-à-mot` is an open-source Firefox extension for language learners. Select a
word or phrase on any webpage, right-click, and choose **Add to mot-à-mot**. The
word, the sentence around it, the page title, and the page URL are saved in a
local vocabulary library.

For French words, mot-à-mot can also ask French Wiktionary for the word's
**gender, part of speech and pronunciation**, then show those as small badges
on the saved card. The long-term goal is an **image-first** flashcard experience:
the app suggests pictures, you pick the one that sticks, and you review with
images instead of translations.

## Current status

**Phase 3 — picture suggestions + library + Anki.** This version can:

- show a right-click menu item for selected text
- save the selected word or phrase
- capture the surrounding sentence when possible
- remember the source page title and URL
- let you choose the language you are learning
- look up French gender, part of speech and pronunciation from Wiktionary
- prevent the same word from being saved twice in the same language
- show recently saved words, with grammar badges, in a small popup
- delete a saved word with a two-click confirmation
- browse a **full library** with search, language filter, and sorting
- **edit** the word or sentence of any saved entry
- **send words to Anki** with one click, through the free AnkiConnect add-on
- **suggest free pictures from Wikimedia** for words that can be photographed,
  with an abstract-word check and a manual override
- put a chosen picture onto the Anki card, with author and licence credited

Not built yet, on purpose: built-in flashcard review, AI features, accounts, and
sync. See [the development plan](docs/DEVELOPMENT_PLAN.md).

## Install from GitHub

Each GitHub Release contains a `mot-a-mot-<version>.xpi` file.

### Firefox Release (the normal Firefox)

Release Firefox refuses to permanently install unsigned XPI files. You can
still use either of these methods:

1. **Temporary load:** open `about:debugging#/runtime/this-firefox`, click
   **Load Temporary Add-on…**, choose the unpacked `manifest.json` or the
   downloaded `.xpi`. It disappears when Firefox closes.
2. **Developer Edition / Nightly:** install one of these Firefox channels, open
   `about:config`, set `xpinstall.signatures.required` to `false`, then open the
   downloaded `.xpi`. It stays installed across restarts.

**Developer Edition** is simply Mozilla's beta channel for people building
extensions — same browser, a little less strict about unsigned add-ons. If you
want the XPI to install on normal Firefox without changing settings, it must be
signed through addons.mozilla.org (AMO), which requires an AMO account and
review. That is a possible future step.

## Run it locally from source

You need [Firefox](https://www.mozilla.org/firefox/new/) and Node.js 18+ for the
tests. There is no build step for development and no npm install needed.

```sh
git clone https://github.com/Habanero030/mot-a-mot.git
cd mot-a-mot
npm test
npm run check
```

Then load it with `web-ext` (temporary profile, auto-reload on file changes):

```sh
npx web-ext run --source-dir . --firefox firefox
```

Or manually, open `about:debugging#/runtime/this-firefox`, click
**Load Temporary Add-on…**, and choose `manifest.json`.

### Try it

1. Open Options from the popup and pick your learning language.
2. Visit a French article and select a word.
3. Right-click → **Add to mot-à-mot**.
4. Open the toolbar popup. French entries show badges such as `masculin`,
   `nom`, and `/ʃa/`.
5. Click **View all** to open the full library. Search, filter, sort, edit, or
   delete any entry there.
6. Click **Add picture** on a card. For a concrete word such as `chat` you will
   see a few Wikimedia photos; pick one, skip, or search anyway if mot-à-mot
   wrongly guessed the word was abstract.
7. With Anki open and AnkiConnect installed, click **Send to Anki** on a card.

A full manual checklist lives in [docs/TESTING.md](docs/TESTING.md).

## Dictionary data and privacy

French grammar hints come from the public
[French Wiktionary](https://fr.wiktionary.org/) API. No account, API key, paid
service or AI is involved. The text is licensed
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

When grammar lookup is enabled (the default), the **selected word alone** is
sent to Wikimedia at save time. Results are cached in IndexedDB for 30 days.
You can switch the lookup off in Options; mot-à-mot will then make no dictionary
request. Saved words, sentences, page titles and URLs always stay on your device.

## Pictures, and what counts as "picturable"

An object detector looks at a photo and finds objects in it. We have the opposite
problem: given a word, should we look for a photo at all? `src/picturability.js`
answers that with small, local rules — no model, no API, no AI:

- a short list of clearly abstract words per language (`abstraction`, `freedom`,
  `Freiheit`, …)
- endings that usually mark abstract nouns (`-tion`, `-ité`, `-ness`, `-heit`, …)
- the part of speech already fetched from Wiktionary, when available

The result is **advice, never a ban**. If mot-à-mot guesses "abstract", you see
the reason and a **Search anyway** button. If it is unsure, it simply offers the
search. Concrete words such as `chat` go straight to the suggestions.

Pictures come from Wikimedia Commons and Wikipedia's `pageimages` API. Both are
free and need no API key. You get up to four candidates, each with its author and
licence. Nothing is written to the entry until you pick one, and **Skip** leaves
it text-only. Results are cached locally for seven days, and the whole feature
can be switched off in Options.

## Sending words to Anki

mot-à-mot does not try to replace Anki — it feeds it. The **Send to Anki** button
uses [AnkiConnect](https://ankiweb.net/shared/info/2055492159), a free community
add-on that exposes a small local API on `http://127.0.0.1:8765`.

### One-time setup

1. Install [Anki](https://apps.ankiweb.net/) on your computer.
2. In Anki: **Tools → Add-ons → Get Add-ons…**, enter code `2055492159`, and
   restart Anki.
3. Keep Anki running while you send words.

### How it works

- A deck called **mot-à-mot** is created automatically if it does not exist.
- mot-à-mot asks Anki which note type to use. It prefers **3. All-Purpose Card**
  (a community card type made for words + example sentences), then **Basic**,
  then any other Basic variant in your profile. If your profile has none, it
  creates a simple `Basic` type for you.
- With **3. All-Purpose Card**, fields are filled as follows:
  - **Front (Example with word blanked out)** — the sentence with the word
    replaced by `____`
  - **Front (Definitions, base word, etc.)** — grammar badges such as
    `masculin · nom`, **without IPA** (pronunciation would give the word away)
  - **Back (a single word/phrase)** — the word, or its **infinitive** when the
    saved word is a conjugated French verb (`mangeais` → `manger`)
  - **Full sentence** — the unmodified example sentence
  - **Extra Info** — IPA, dictionary form, source link, Wiktionary credit, and
    picture credit
  - **Front (Picture)** — the chosen picture, stored as a local Anki media file
- With **Basic**, the picture and word go on the front (no IPA); the infinitive
  when different, sentence, source and credits go on the back.

French Wiktionary stores a verb's dictionary form in `{{fr-verbe-flexion|manger|…}}`.
mot-à-mot reads it when you save the word, so the answer side of the card is
always the form you would look up in a dictionary. Pronunciation is kept on the
back only, where it cannot spoil the recall exercise.
- Tags include `mot-a-mot`, the language code, and a gender tag when known.
- The **Delete** button sits in the top-right corner of each card, separate
  from the main actions underneath.
- Duplicate words are not added twice; the button reports **In Anki ✓** instead.
- **Send all shown to Anki** sends every entry currently visible after your
  search and filters.

This is entirely local: the browser talks only to Anki on your own machine. No
account, cloud service, or paid API is involved. If Anki is closed, you get a
friendly message and nothing is lost — the word stays in your library.

## Why these choices?

The short version:

- **Firefox first, standard WebExtensions APIs.** No framework, no bundler.
- **IndexedDB for words and lookup cache.** Objects, indexes, and a unique key
  that stops duplicated entries.
- **`browser.storage.local` for preferences.** A couple of settings do not need
  a database.
- **A tiny content script.** It only reads the selection; all rules live in
  plain functions that can be tested with `node --test`.
- **Wiktionary API for grammar.** Free, credited, and easy to turn off.
- **Wikimedia for pictures.** Free, attributed, no key, and easy to turn off.
- **AnkiConnect for spaced repetition.** Reuse a mature reviewer instead of
  rebuilding one; the bridge is a single small local HTTP call.
- **No backend, no account, no paid APIs, no AI.**

The longer explanation is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Project structure

```text
mot-à-mot/
├── manifest.json              # Extension permissions and entry points
├── background.html            # Host page for the background module
├── popup.html                 # Toolbar popup
├── options.html               # Language + dictionary settings
├── library.html               # Full library: search, filter, edit, send to Anki
├── styles.css                 # Shared warm/green design system
├── src/
│   ├── core.js                # Pure rules: normalize, sentence, dedupe key
│   ├── dictionary.js          # Wiktionary fetch + pure wikitext parser
│   ├── filter.js              # Pure search / filter / sort rules
│   ├── picturability.js       # Pure "can this word be pictured?" rules
│   ├── image-picker.js        # Shared choose-an-image dialog
│   ├── images/provider.js     # Wikimedia suggestions + pure parsers
│   ├── anki.js                # AnkiConnect bridge + pure note builder
│   ├── ui.js                  # Shared card renderer
│   ├── library.js             # Library page logic
│   ├── storage.js             # Small IndexedDB wrapper
│   ├── settings.js            # Preferences in browser.storage.local
│   ├── languages.js           # Supported languages
│   ├── background.js          # Context menu + save flow
│   ├── content.js             # Reads selection on a webpage
│   ├── popup.js               # Popup rendering
│   └── options.js             # Options page logic
├── scripts/
│   └── release.sh             # Builds the XPI for GitHub Releases
├── tests/                     # Node tests (no browser needed)
└── docs/                      # Architecture, plan, testing
```

## Building an XPI

```sh
npm run build:xpi
```

This creates `mot-a-mot-<version>.xpi` using the `zip` command, which is
preinstalled on most Linux and macOS systems. The GitHub Release workflow does
the same thing automatically when a `v*` tag is pushed.

## Contributing

Issues and pull requests are welcome. Keep changes small, add a test for pure
logic when you can, and update the development plan if a phase is completed.
Run `npm test` and `npm run check` before opening a pull request.

## License

MIT — see [LICENSE](LICENSE). Dictionary data is from Wiktionary, CC BY-SA 4.0.
Each picture keeps the licence shown on its Wikimedia file page; mot-à-mot
records the author and licence on the card and in the Anki note.
