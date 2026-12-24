import { expect, test } from 'bun:test';
import { READ_CHUNK_BYTES } from './constants.ts';
import { readLines } from './read-lines.ts';
import { buildFileAPI } from './test-utils/build-file-api.ts';

test('it reads a line that crosses two ranges whole, a character cut by the range included', async () => {
  // the two bytes of the é lie on either side of the first range's end
  const long = `${'a'.repeat(READ_CHUNK_BYTES - 1)}é`;
  const $ = buildFileAPI(new Map([['/t', new TextEncoder().encode(`${long}\nlast`)]]));

  const lines = await readLines($, '/t', () => true);

  expect({ count: lines.length, whole: lines[0] === long, last: lines[1] }).toStrictEqual({
    count: 2,
    whole: true,
    last: 'last',
  });
});

test('it returns only the lines it was asked to keep', async () => {
  const $ = buildFileAPI(new Map([['/t', new TextEncoder().encode('keep\ndrop\nkeep too\n')]]));

  const lines = await readLines($, '/t', (line) => line.startsWith('keep'));

  expect(lines).toStrictEqual(['keep', 'keep too']);
});
