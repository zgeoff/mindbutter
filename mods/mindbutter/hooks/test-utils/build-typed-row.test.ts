import { expect, test } from 'bun:test';
import { buildTypedRow } from './build-typed-row.ts';

test('it builds a row of a typed message with a prompt ID of its own', () => {
  expect(JSON.parse(buildTypedRow({ uuid: 'u1', text: 'water the ferns' }))).toStrictEqual({
    type: 'user',
    isSidechain: false,
    uuid: 'u1',
    promptId: 'prompt-u1',
    promptSource: 'typed',
    message: { role: 'user', content: 'water the ferns' },
  });
});
