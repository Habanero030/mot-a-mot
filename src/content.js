/**
 * Content script: deliberately small.
 *
 * It only reads the selection and the text of the nearest paragraph-like
 * element, then hands that data to the background page. All decisions (cleaning,
 * sentence detection, deduplication, saving) live in testable modules.
 *
 * This file is a classic script because Firefox content scripts declared in the
 * manifest are not ES modules.
 */
(function () {
  const MESSAGE_TYPE = 'motamot:get-selection';
  const BLOCK_SELECTOR = 'p, li, h1, h2, h3, h4, h5, h6, blockquote, figcaption, td, th, div';

  function selectionContext() {
    const selection = window.getSelection();
    const selectedText = selection ? selection.toString() : '';

    let contextText = '';
    try {
      const range = selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;
      let node = range ? range.commonAncestorContainer : null;
      if (node && node.nodeType === Node.TEXT_NODE) node = node.parentElement;

      const block = node && node.closest ? node.closest(BLOCK_SELECTOR) : null;
      contextText = (block && (block.innerText || block.textContent)) ||
        (document.body && document.body.innerText) ||
        '';
    } catch (error) {
      contextText = '';
    }

    return {
      selectionText: String(selectedText),
      contextText: String(contextText).slice(0, 4000),
    };
  }

  browser.runtime.onMessage.addListener((message) => {
    if (!message || message.type !== MESSAGE_TYPE) return undefined;
    return Promise.resolve(selectionContext());
  });
})();
