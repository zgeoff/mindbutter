import { expect, test } from 'bun:test';
import { buildFakeEncoder } from './build-fake-encoder.ts';
import { resolveEncoderContract } from './resolve-encoder-contract.ts';

test.each(resolveEncoderContract())('#buildFakeEncoder %s', async (_title, check) => {
  await check(buildFakeEncoder());
});

test('it encodes a word and its synonym as the same direction', async () => {
  const encoder = buildFakeEncoder({ synonyms: { car: 'vehicle' } });

  const [first, second] = await encoder.encode(['car', 'vehicle'], 'document');

  expect(first).toStrictEqual(second);
});

test('it encodes texts with no word in common as far apart', async () => {
  const encoder = buildFakeEncoder();

  const [first, second] = await encoder.encode(['boiler', 'lactose'], 'document');

  const similarity = first?.reduce((sum, value, index) => sum + value * (second?.[index] ?? 0), 0);

  expect(similarity).toBeWithin(-0.3, 0.3);
});

test('it records each call with the texts and what they were encoded as', async () => {
  const encoder = buildFakeEncoder();

  await encoder.encode(['a'], 'query');

  expect(encoder.calls).toStrictEqual([{ texts: ['a'], as: 'query' }]);
});

test('it runs the callback once for each text it encodes', async () => {
  let texts = 0;

  const encoder = buildFakeEncoder({
    onText: () => {
      texts += 1;
    },
  });

  await encoder.encode(['a', 'b'], 'document');

  expect(texts).toBe(2);
});
