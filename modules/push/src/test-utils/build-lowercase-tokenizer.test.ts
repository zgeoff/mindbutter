import { expect, test } from 'bun:test';
import { buildLowercaseTokenizer } from './build-lowercase-tokenizer.ts';

test('it lower-cases each text and splits it on anything that is not a letter or a digit', async () => {
  const tokenize = buildLowercaseTokenizer();

  const words = await tokenize(['Add a Changelog-entry, v2.', '']);

  expect(words).toStrictEqual([['add', 'a', 'changelog', 'entry', 'v2'], []]);
});

test('it keeps a word in another script whole', async () => {
  const tokenize = buildLowercaseTokenizer();

  const words = await tokenize(['Журнал изменений']);

  expect(words).toStrictEqual([['журнал', 'изменений']]);
});
