import { expect, test } from 'bun:test';
import { readSavedLines } from './read-saved-lines.ts';
import { buildFileAPI } from './test-utils/build-file-api.ts';

test('it reads the saved lines, null ones included', async () => {
  const $ = buildFileAPI(
    new Map([['/lines.json', new TextEncoder().encode('{"u1":"Agreed.","u2":null,"u3":4}')]]),
  );

  const saved = await readSavedLines($, '/lines.json');

  expect(saved).toStrictEqual({
    lines: { u1: 'Agreed.', u2: null },
    isReadable: true,
  });
});

test('it reads no lines when there is no file', async () => {
  const $ = buildFileAPI(new Map());

  const saved = await readSavedLines($, '/lines.json');

  expect(saved).toStrictEqual({ lines: {}, isReadable: true });
});

test('it says a file with no JSON object is unreadable', async () => {
  const $ = buildFileAPI(new Map([['/lines.json', new TextEncoder().encode('{"u1":')]]));

  const saved = await readSavedLines($, '/lines.json');

  expect(saved).toStrictEqual({ lines: {}, isReadable: false });
});
