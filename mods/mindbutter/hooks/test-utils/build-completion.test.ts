import { expect, test } from 'bun:test';
import { buildCompletion } from './build-completion.ts';

test('it builds an answered call with the text given', () => {
  expect(buildCompletion('[]')).toMatchObject({ isAnswered: true, text: '[]' });
});
