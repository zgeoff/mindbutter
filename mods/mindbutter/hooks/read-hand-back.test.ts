import { expect, test } from 'bun:test';
import { createQueue } from './create-queue.ts';
import { readHandBack } from './read-hand-back.ts';
import { buildFileAPI } from './test-utils/build-file-api.ts';
import { buildStubAPI } from './test-utils/build-stub-api.ts';
import { buildTypedRow } from './test-utils/build-typed-row.ts';
import type { ModAPI } from './types.ts';

test('it keeps the first saved answer when two compactions ask about one reply at once', async () => {
  const transcript = buildTypedRow({ uuid: 'u1', text: 'yes' });

  const files = new Map([['/transcript.jsonl', new TextEncoder().encode(transcript)]]);

  let asked = 0;

  const $: Pick<ModAPI, 'fs' | 'http' | 'model' | 'process'> = {
    ...buildStubAPI().$,
    ...buildFileAPI(files),
    model: {
      complete: () => {
        asked += 1;

        return Promise.resolve({
          isAnswered: true,
          text: `{"u1":"Answer ${asked}"}`,
          usage: {
            input_tokens: 1,
            output_tokens: 1,
            cache_read_input_tokens: 0,
            cache_creation_input_tokens: 0,
          },
        });
      },
    },
  };

  const place = { transcriptPath: '/transcript.jsonl', sessionDir: '/session' };
  const settings = { isPrecompute: false, keyCommand: '' };
  const serialize = createQueue();

  const handBacks = await Promise.all([
    readHandBack($, place, settings, serialize),
    readHandBack($, place, settings, serialize),
  ]);

  expect({
    entries: handBacks.map((handBack) => handBack.list?.text?.split('\n\n')[1]),
    saved: new TextDecoder().decode(files.get('/session/lines.json')),
  }).toStrictEqual({
    entries: ['- yes [Answer 1]', '- yes [Answer 1]'],
    saved: '{"u1":"Answer 1"}',
  });
});

test('it builds no list for a precompute over the limit', async () => {
  const stub = buildStubAPI();

  const rows = Array.from({ length: 41 }, (_, index) =>
    buildTypedRow({ uuid: `u${index + 1}`, text: 'x'.repeat(2000) }),
  );

  stub.files.set('/transcript.jsonl', new TextEncoder().encode(rows.join('\n')));

  const handBack = await readHandBack(
    stub.$,
    { transcriptPath: '/transcript.jsonl', sessionDir: '/session' },
    { isPrecompute: true, keyCommand: '' },
    createQueue(),
  );

  expect(handBack.list?.text).toBeNull();
});
