/**
 * Shared picture picker for the popup and the library.
 *
 * The classifier only gives advice. Candidates are fetched from Wikimedia but
 * nothing is written to the entry here: the caller decides what to save. That
 * keeps the "learner chooses" rule in one obvious place.
 *
 * Returns a candidate object, `{ remove: true }`, or `null` (skipped).
 */
import { classifyPicturability } from './picturability.js';
import { suggest } from './images/provider.js';
import { isImageLookupEnabled } from './settings.js';

function buildDialog() {
  const dialog = document.createElement('dialog');
  dialog.className = 'modal image-picker';
  dialog.id = 'image-picker';
  dialog.innerHTML = `
    <div class="modal-panel">
      <div class="row between">
        <h2 id="picker-heading">Pictures</h2>
        <button type="button" class="card-action" data-picker="close" aria-label="Close">Close</button>
      </div>
      <p id="picker-note" class="muted"></p>
      <div id="picker-grid" class="image-grid"></div>
      <p id="picker-status" class="status" role="status" aria-live="polite"></p>
      <div class="modal-actions">
        <button type="button" class="card-action action-remove" data-picker="remove" hidden>Remove picture</button>
        <button type="button" class="card-action" data-picker="override" hidden>Search anyway</button>
        <button type="button" class="card-action" data-picker="close">Skip</button>
      </div>
    </div>
  `;
  document.body.append(dialog);
  return dialog;
}

function makeChoice(candidate) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'image-choice';
  button.dataset.picker = 'candidate';
  button._candidate = candidate;
  button.title = `${candidate.title} — ${candidate.author} · ${candidate.license}`;

  const image = document.createElement('img');
  image.src = candidate.thumb;
  image.alt = candidate.title;
  image.loading = 'lazy';

  const title = document.createElement('span');
  title.className = 'image-choice-title';
  title.textContent = candidate.title;

  const credit = document.createElement('span');
  credit.className = 'image-choice-credit';
  credit.textContent = `${candidate.license} · ${candidate.source === 'wikipedia' ? 'Wikipedia' : 'Commons'}`;

  button.append(image, title, credit);
  return button;
}

/**
 * Open the picker and resolve with the learner's choice.
 * Pure DOM/network glue; no storage writes.
 */
export function pickImage(entry) {
  return new Promise((resolve) => {
    const dialog = buildDialog();
    const heading = dialog.querySelector('#picker-heading');
    const note = dialog.querySelector('#picker-note');
    const grid = dialog.querySelector('#picker-grid');
    const status = dialog.querySelector('#picker-status');
    const overrideButton = dialog.querySelector('[data-picker="override"]');
    const removeButton = dialog.querySelector('[data-picker="remove"]');

    let settled = false;
    function finish(value) {
      if (settled) return;
      settled = true;
      if (dialog.open) dialog.close();
      resolve(value);
    }

    dialog.addEventListener(
      'close',
      () => {
        dialog.remove();
        finish(null);
      },
      { once: true },
    );

    dialog.addEventListener('click', (event) => {
      const button = event.target.closest('[data-picker]');
      if (!button) return;
      const action = button.dataset.picker;
      if (action === 'close') finish(null);
      if (action === 'remove') finish({ remove: true });
      if (action === 'override') load(true);
      if (action === 'candidate') finish(button._candidate);
    });

    heading.textContent = `Pictures for “${entry.word}”`;
    removeButton.hidden = !entry.image;

    async function load(force = false) {
      grid.replaceChildren();
      status.textContent = '';
      status.classList.remove('is-error');
      overrideButton.hidden = true;

      if (!(await isImageLookupEnabled())) {
        note.textContent = 'Picture search is switched off in Options. You can still remove or keep a saved picture.';
        return;
      }

      const verdict = classifyPicturability(entry.word, entry.language, entry.dictionary);
      note.textContent = verdict.reason;

      if (verdict.value === 'no' && !force) {
        overrideButton.hidden = false;
        return;
      }

      status.textContent = 'Looking for pictures…';
      try {
        const { candidates } = await suggest(entry.word, entry.language);
        status.textContent = '';
        if (!candidates.length) {
          note.textContent = 'No pictures found right now. You can try again later.';
          return;
        }
        grid.replaceChildren(...candidates.map(makeChoice));
      } catch (error) {
        status.textContent = error.message || 'Could not reach Wikimedia right now.';
        status.classList.add('is-error');
      }
    }

    dialog.showModal();
    load();
  });
}
