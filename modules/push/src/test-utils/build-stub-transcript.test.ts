import { expect, test } from 'bun:test';
import { buildStubTranscript } from './build-stub-transcript.ts';

test('it answers a known path with its read and records the call', async () => {
  const stub = buildStubTranscript({
    '/t/a.jsonl': { kind: 'read', texts: ['one'], from: 0, to: 9 },
  });

  const read = await stub.transcript.readAgentText('/t/a.jsonl', 4);

  expect([read, stub.calls]).toStrictEqual([
    { kind: 'read', texts: ['one'], from: 0, to: 9 },
    [{ path: '/t/a.jsonl', from: 4, to: undefined }],
  ]);
});

test('it says missing for an unknown path', async () => {
  const stub = buildStubTranscript({});

  const read = await stub.transcript.readAgentText('/t/gone.jsonl', 0);

  expect(read).toStrictEqual({ kind: 'missing' });
});

test('it gives the owner message of a path, or null', async () => {
  const stub = buildStubTranscript({}, { '/t/a.jsonl': 'add a changelog entry' });

  const messages = [
    await stub.transcript.readOwnerMessage('/t/a.jsonl', 0),
    await stub.transcript.readOwnerMessage('/t/b.jsonl', 0),
  ];

  expect(messages).toStrictEqual(['add a changelog entry', null]);
});

test('it gives the owner message in a range from its own map', async () => {
  const stub = buildStubTranscript({}, {}, { '/t/a.jsonl': 'in the range' });

  const messages = [
    await stub.transcript.readOwnerMessage('/t/a.jsonl', 0, 9),
    await stub.transcript.readOwnerMessage('/t/a.jsonl', 0),
  ];

  expect(messages).toStrictEqual(['in the range', null]);
});
