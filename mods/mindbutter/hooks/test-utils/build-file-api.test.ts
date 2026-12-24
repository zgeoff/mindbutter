import { expect, test } from 'bun:test';
import { buildFileAPI } from './build-file-api.ts';

test('#buildFileAPI reads the range asked for of a file it wrote', async () => {
  const $ = buildFileAPI(new Map());

  await $.fs.write('/a', 'abcdef');

  const read = await $.fs.read('/a', { as: 'bytes', offset: 1, length: 3 });

  expect(read).toStrictEqual({
    base64: btoa('bcd'),
  });
});
