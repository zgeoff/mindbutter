import { expect, test } from 'bun:test';
import { readSavedChanges } from './read-saved-changes.ts';
import { buildFileAPI } from './test-utils/build-file-api.ts';

test.each([
  [
    '{"lastReadID":"u3","changes":[{"earlierIDs":["u1"],"laterIDs":["u2"]}]}',
    { changes: [{ earlierIDs: ['u1'], laterIDs: ['u2'] }], lastReadID: 'u3', isReadable: true },
  ],
  ['{"lastReadID":"u3"}', { changes: [], lastReadID: null, isReadable: false }],
  [
    '{"lastReadID":"u3","changes":[{"earlierIDs":[1]}]}',
    { changes: [], lastReadID: null, isReadable: false },
  ],
])('it reads %s', async (text, saved) => {
  const $ = buildFileAPI(new Map([['/changes.json', new TextEncoder().encode(text)]]));

  const read = await readSavedChanges($, '/changes.json');

  expect(read).toStrictEqual(saved);
});

test('it reads no file as no answer', async () => {
  const $ = buildFileAPI(new Map());

  const read = await readSavedChanges($, '/changes.json');

  expect(read).toStrictEqual({ changes: [], lastReadID: null, isReadable: true });
});
