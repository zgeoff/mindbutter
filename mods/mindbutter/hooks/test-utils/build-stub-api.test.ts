import { expect, test } from 'bun:test';
import { buildStubAPI } from './build-stub-api.ts';

test('it answers each model by name and records what it was asked', async () => {
  const stub = buildStubAPI();

  const changes = await stub.$.model.complete({ model: 'opus', prompt: 'a' });
  const lines = await stub.$.model.complete({ model: 'sonnet', prompt: 'b' });

  expect({ texts: [changes.text, lines.text], asked: stub.completions }).toStrictEqual({
    texts: ['[]', '{}'],
    asked: [
      { model: 'opus', prompt: 'a' },
      { model: 'sonnet', prompt: 'b' },
    ],
  });
});

test('it refuses a program it does not stand for', async () => {
  const stub = buildStubAPI();

  await expect(stub.$.process.run(['curl'])).rejects.toThrow('no such program');
});
