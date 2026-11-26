import { LANGUAGES } from './languages.js';
import {
  getLearningLanguage,
  isDictionaryLookupEnabled,
  isImageLookupEnabled,
  setDictionaryLookupEnabled,
  setImageLookupEnabled,
  setLearningLanguage,
} from './settings.js';

const select = document.querySelector('#language-select');
const dictionaryToggle = document.querySelector('#dictionary-toggle');
const imageToggle = document.querySelector('#image-toggle');
const status = document.querySelector('#status');

function notifyExtension() {
  browser.runtime
    .sendMessage({ type: 'motamot:changed', reason: 'settings' })
    .catch(() => {});
}

for (const language of LANGUAGES) {
  const option = document.createElement('option');
  option.value = language.code;
  option.textContent = `${language.native} — ${language.label}`;
  select.append(option);
}

const [languageCode, dictionaryEnabled, imageEnabled] = await Promise.all([
  getLearningLanguage(),
  isDictionaryLookupEnabled(),
  isImageLookupEnabled(),
]);
select.value = languageCode;
dictionaryToggle.checked = dictionaryEnabled;
imageToggle.checked = imageEnabled;

select.addEventListener('change', async () => {
  status.textContent = 'Saving…';
  try {
    const code = await setLearningLanguage(select.value);
    status.textContent = `Saved. New words will be tagged as ${code.toUpperCase()}.`;
    notifyExtension();
  } catch (error) {
    status.textContent = 'Could not save that choice.';
    console.error(error);
  }
});

dictionaryToggle.addEventListener('change', async () => {
  try {
    await setDictionaryLookupEnabled(dictionaryToggle.checked);
    status.textContent = dictionaryToggle.checked
      ? 'Grammar lookup is on for French words.'
      : 'Grammar lookup is off. No dictionary requests will be made.';
    notifyExtension();
  } catch (error) {
    status.textContent = 'Could not save that choice.';
    console.error(error);
  }
});

imageToggle.addEventListener('change', async () => {
  try {
    await setImageLookupEnabled(imageToggle.checked);
    status.textContent = imageToggle.checked
      ? 'Wikimedia picture searches are on.'
      : 'Picture searches are off. You can still choose from cached results.';
    notifyExtension();
  } catch (error) {
    status.textContent = 'Could not save that choice.';
    console.error(error);
  }
});
