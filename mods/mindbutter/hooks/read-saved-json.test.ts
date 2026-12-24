import { expect, test } from 'bun:test';
import { readSavedJSON } from './read-saved-json.ts';
import { buildFileAPI } from './test-utils/build-file-api.ts';

test.each([
  ['{"u1":1}', { fields: { u1: 1 }, isReadable: true }],
  ['{"u1":', { fields: {}, isReadable: false }],
  ['[]', { fields: {}, isReadable: false }],
])('it reads %s', async (text, saved) => {
  const $ = buildFileAPI(new Map([['/a.json', new TextEncoder().encode(text)]]));

  const read = await readSavedJSON($, '/a.json');

  expect(read).toStrictEqual(saved);
});

test('it reads no file as nothing saved', async () => {
  const $ = buildFileAPI(new Map());

  const read = await readSavedJSON($, '/a.json');

  expect(read).toStrictEqual({ fields: {}, isReadable: true });
});
