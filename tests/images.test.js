import test from 'node:test';
import assert from 'node:assert/strict';

import {
  stripTrackingParams,
  stripHtml,
  isUsableImageUrl,
  titleFromImageUrl,
  parseCommonsPage,
} from '../src/images/provider.js';

test('tracking parameters are removed from Wikimedia URLs', () => {
  const url =
    'https://upload.wikimedia.org/wikipedia/commons/a/ab/Chat.jpg?utm_source=commons&utm_campaign=api';
  assert.equal(stripTrackingParams(url), 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Chat.jpg');
});

test('HTML metadata is turned into plain text', () => {
  assert.equal(stripHtml('<a href="/wiki/User:Jane">Jane &amp; Co</a>'), 'Jane & Co');
  assert.equal(stripHtml(''), '');
});

test('only ordinary bitmap images are accepted', () => {
  assert.equal(isUsableImageUrl('https://example.test/cat.JPEG'), true);
  assert.equal(isUsableImageUrl('https://example.test/cat.webp?size=1'), true);
  assert.equal(isUsableImageUrl('https://example.test/cat.svg'), false);
  assert.equal(isUsableImageUrl('not a url'), false);
});

test('a file title can be recovered from an upload URL', () => {
  assert.equal(
    titleFromImageUrl('https://upload.wikimedia.org/wikipedia/commons/2/2d/Exemple_de_chats.jpg'),
    'File:Exemple de chats.jpg',
  );
});

const commonsPage = {
  pageid: 42,
  title: 'File:Cat on snow.jpg',
  index: 1,
  imageinfo: [
    {
      url: 'https://upload.wikimedia.org/wikipedia/commons/b/b6/Cat_on_snow.jpg?utm_source=commons',
      thumburl: 'https://thumb.wikimedia.org/commons/thumb/b/b6/Cat_on_snow.jpg/480px-Cat_on_snow.jpg',
      descriptionurl: 'https://commons.wikimedia.org/wiki/File:Cat_on_snow.jpg',
      extmetadata: {
        Artist: { value: '<a href="/wiki/User:Jane">Jane Doe</a>' },
        LicenseShortName: { value: 'CC BY-SA 4.0' },
        LicenseUrl: { value: 'https://creativecommons.org/licenses/by-sa/4.0' },
      },
    },
  ],
};

test('parseCommonsPage keeps the fields the learner needs', () => {
  const candidate = parseCommonsPage(commonsPage);
  assert.equal(candidate.title, 'Cat on snow.jpg');
  assert.equal(candidate.author, 'Jane Doe');
  assert.equal(candidate.license, 'CC BY-SA 4.0');
  assert.equal(candidate.full, 'https://upload.wikimedia.org/wikipedia/commons/b/b6/Cat_on_snow.jpg');
  assert.equal(candidate.medium, 'https://thumb.wikimedia.org/commons/thumb/b/b6/Cat_on_snow.jpg/480px-Cat_on_snow.jpg');
  assert.equal(candidate.thumb, candidate.medium);
  assert.equal(candidate.source, 'commons');
});

test('parseCommonsPage ignores missing or non-image pages', () => {
  assert.equal(parseCommonsPage({ missing: true }), null);
  assert.equal(parseCommonsPage({ title: 'File:Diagram.svg', imageinfo: [{ url: 'https://x.test/a.svg' }] }), null);
});
