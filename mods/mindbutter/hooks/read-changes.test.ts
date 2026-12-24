import { expect, test } from 'bun:test';
import { createQueue } from './create-queue.ts';
import { readChanges } from './read-changes.ts';
import { buildCompletion } from './test-utils/build-completion.ts';
import { buildStubAPI } from './test-utils/build-stub-api.ts';
import type { CompleteResult, CutContext, ModAPI } from './types.ts';

function setupTest() {
  const stub = buildStubAPI();
  const older = Promise.withResolvers<CompleteResult>();
  const newer = Promise.withResolvers<CompleteResult>();

  const $: Pick<ModAPI, 'fs' | 'model'> = {
    fs: stub.$.fs,
    model: {
      // only the newer compaction has message 61
      complete: (request) => (request.prompt.includes('\n#61 ') ? newer.promise : older.promise),
    },
  };

  const serialize = createQueue();

  return {
    older,
    newer,
    files: stub.files,
    read: (count: number) => {
      const context: CutContext = {
        sessionDir: '/session',
        messages: Array.from({ length: count }, (_, index) => ({
          id: `u${index + 1}`,
          text: 'paint the shed',
          agentRowsBefore: 0,
        })),
        agentRows: [],
        lines: {},
        isPrecompute: false,
        keyCommand: '',
      };

      return readChanges($, context, serialize);
    },
  };
}

test('it keeps its own answer over one saved meanwhile that had read fewer messages', async () => {
  const ctx = setupTest();
  const reads = [ctx.read(40), ctx.read(61)] as const;

  ctx.older.resolve(buildCompletion('[{"earlier":[2],"later":[40],"what":"gate"}]'));

  await reads[0];

  ctx.newer.resolve(buildCompletion('[{"earlier":[1],"later":[61],"what":"shed"}]'));

  const result = await reads[1];

  const saved = new TextDecoder().decode(ctx.files.get('/session/changes.json'));

  expect({ changes: result.changes, isSaved: result.isSaved, saved }).toStrictEqual({
    changes: [{ earlierIDs: ['u1'], laterIDs: ['u61'] }],
    isSaved: false,
    saved: '{"lastReadID":"u61","changes":[{"earlierIDs":["u1"],"laterIDs":["u61"]}]}',
  });
});

test('it uses an answer saved meanwhile that had read more messages, and says it was a saved one', async () => {
  const ctx = setupTest();
  const reads = [ctx.read(40), ctx.read(61)] as const;

  ctx.newer.resolve(buildCompletion('[{"earlier":[1],"later":[61],"what":"shed"}]'));

  await reads[1];

  ctx.older.resolve(buildCompletion('[{"earlier":[2],"later":[40],"what":"gate"}]'));

  const result = await reads[0];

  const saved = new TextDecoder().decode(ctx.files.get('/session/changes.json'));

  expect({ changes: result.changes, isSaved: result.isSaved, saved }).toStrictEqual({
    changes: [{ earlierIDs: ['u1'], laterIDs: ['u61'] }],
    isSaved: true,
    saved: '{"lastReadID":"u61","changes":[{"earlierIDs":["u1"],"laterIDs":["u61"]}]}',
  });
});
