import { expect, test } from 'bun:test';
import { appendFileSync, writeFileSync } from 'node:fs';
import { appendFile, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { resolveTranscriptContract } from '@mindbutter/push/test-utils/resolve-transcript-contract';
import { toSettledResult } from '@zgeoff/std';
import { createTempDir } from '@zgeoff/testing/fs';
import { createFileTranscript } from './create-file-transcript.ts';
import { buildAssistantLine } from './test-utils/build-assistant-line.ts';
import { buildOwnerLine } from './test-utils/build-owner-line.ts';

function setupTest() {
  const folder = createTempDir('mindbutter-transcript');

  return { path: join(folder.path, 'session.jsonl'), transcript: createFileTranscript() };
}

test.each(resolveTranscriptContract())('#createFileTranscript %s', async (_title, check) => {
  const ctx = setupTest();

  const append = async (line: string) => {
    const before = await toSettledResult(stat(ctx.path));

    const from = before.status === 'fulfilled' ? before.value.size : 0;

    await appendFile(ctx.path, line);

    return { from, to: from + Buffer.byteLength(line) };
  };

  await check({
    transcript: ctx.transcript,
    path: ctx.path,
    appendAgentText: (text) => append(buildAssistantLine(text)),
    appendOwnerMessage: (text) => append(buildOwnerLine(text)),
    removeFile: () => rm(ctx.path),
  });
});

test('it reads the text of every line from the offset, and the offset it ended on', async () => {
  const ctx = setupTest();

  writeFileSync(ctx.path, buildAssistantLine('first') + buildAssistantLine('second'));

  const read = await ctx.transcript.readAgentText(ctx.path, 0);

  expect(read).toStrictEqual({
    kind: 'read',
    texts: ['first', 'second'],
    from: 0,
    to: Buffer.byteLength(buildAssistantLine('first') + buildAssistantLine('second')),
    size: Buffer.byteLength(buildAssistantLine('first') + buildAssistantLine('second')),
  });
});

test('it reads only what the file gained since the offset', async () => {
  const ctx = setupTest();

  writeFileSync(ctx.path, buildAssistantLine('first'));
  appendFileSync(ctx.path, buildAssistantLine('second'));

  const second = await ctx.transcript.readAgentText(
    ctx.path,
    Buffer.byteLength(buildAssistantLine('first')),
  );

  expect(second).toMatchObject({ kind: 'read', texts: ['second'] });
});

test('it stops before a last line that is not complete, and reads it once it is', async () => {
  const ctx = setupTest();

  writeFileSync(ctx.path, buildAssistantLine('first') + buildAssistantLine('second').slice(0, 20));

  const partial = await ctx.transcript.readAgentText(ctx.path, 0);

  writeFileSync(ctx.path, buildAssistantLine('first') + buildAssistantLine('second'));

  const whole = await ctx.transcript.readAgentText(
    ctx.path,
    Buffer.byteLength(buildAssistantLine('first')),
  );

  expect([partial, whole]).toMatchObject([
    { texts: ['first'], to: Buffer.byteLength(buildAssistantLine('first')) },
    { texts: ['second'] },
  ]);
});

test('it skips a line that is not JSON', async () => {
  const ctx = setupTest();

  writeFileSync(ctx.path, `not json\n${buildAssistantLine('kept')}`);

  const read = await ctx.transcript.readAgentText(ctx.path, 0);

  expect(read).toMatchObject({ texts: ['kept'] });
});

test('it reads the last 64 KiB when more is waiting, from the first line that starts in it', async () => {
  const ctx = setupTest();
  const filler = buildAssistantLine('x'.repeat(1000));
  const lineBytes = Buffer.byteLength(filler);
  const last = buildAssistantLine('the last line');

  writeFileSync(ctx.path, filler.repeat(100) + last);

  const size = 100 * lineBytes + Buffer.byteLength(last);

  const read = await ctx.transcript.readAgentText(ctx.path, 0);

  expect(read).toMatchObject({
    kind: 'read',
    from: Math.ceil((size - 64 * 1024) / lineBytes) * lineBytes,
    to: size,
    texts: expect.arrayContaining(['the last line']),
  });
});

test('it moves past a line longer than 64 KiB, so the cursor advances', async () => {
  const ctx = setupTest();
  const huge = buildAssistantLine('x'.repeat(80_000));

  writeFileSync(ctx.path, huge);

  const read = await ctx.transcript.readAgentText(ctx.path, 0);

  expect(read).toStrictEqual({
    kind: 'read',
    texts: [],
    from: Buffer.byteLength(huge),
    to: Buffer.byteLength(huge),
    size: Buffer.byteLength(huge),
  });
});

test('it reads from the start of a file that is shorter than the offset', async () => {
  const ctx = setupTest();

  writeFileSync(ctx.path, buildAssistantLine('new file'));

  const read = await ctx.transcript.readAgentText(ctx.path, 5000);

  expect(read).toMatchObject({ texts: ['new file'], from: 0 });
});

test('it says missing for a file that is gone', async () => {
  const ctx = setupTest();

  const read = await ctx.transcript.readAgentText(ctx.path, 0);

  expect(read).toStrictEqual({ kind: 'missing' });
});

test('it reads the fixed range it was given, and never past it', async () => {
  const ctx = setupTest();
  const first = buildAssistantLine('first');

  writeFileSync(ctx.path, first + buildAssistantLine('second'));

  const read = await ctx.transcript.readAgentText(ctx.path, 0, Buffer.byteLength(first));

  expect(read).toStrictEqual({
    kind: 'read',
    texts: ['first'],
    from: 0,
    to: Buffer.byteLength(first),
    size: Buffer.byteLength(first + buildAssistantLine('second')),
  });
});

test('it reads the first owner message from the offset on', async () => {
  const ctx = setupTest();
  const before = buildOwnerLine('an earlier message');

  writeFileSync(
    ctx.path,
    before +
      buildAssistantLine('a reply') +
      buildOwnerLine('add a changelog entry') +
      buildOwnerLine('later'),
  );

  const message = await ctx.transcript.readOwnerMessage(ctx.path, Buffer.byteLength(before));

  expect(message).toBe('add a changelog entry');
});

test('it reads the Codex prompt, not the instructions Codex injects before it', async () => {
  const ctx = setupTest();

  writeFileSync(
    ctx.path,
    `${JSON.stringify({
      type: 'response_item',
      payload: {
        type: 'message',
        role: 'user',
        content: [{ type: 'input_text', text: '# AGENTS.md instructions for /home/ada/src/kite' }],
      },
    })}\n${JSON.stringify({
      type: 'event_msg',
      payload: { type: 'user_message', message: 'add a changelog entry' },
    })}\n`,
  );

  const message = await ctx.transcript.readOwnerMessage(ctx.path, 0);

  expect(message).toBe('add a changelog entry');
});

test('it reads the Codex prompt after injected instructions longer than 64 KiB', async () => {
  const ctx = setupTest();

  writeFileSync(
    ctx.path,
    `${JSON.stringify({
      type: 'response_item',
      payload: {
        type: 'message',
        role: 'user',
        content: [{ type: 'input_text', text: 'keep each entry short. '.repeat(4000) }],
      },
    })}\n${JSON.stringify({
      type: 'event_msg',
      payload: { type: 'user_message', message: 'add a changelog entry' },
    })}\n`,
  );

  const message = await ctx.transcript.readOwnerMessage(ctx.path, 0);

  expect(message).toBe('add a changelog entry');
});

test('it gives null when no owner message follows the offset, or the file is gone', async () => {
  const ctx = setupTest();

  writeFileSync(ctx.path, buildAssistantLine('a reply'));

  const none = await ctx.transcript.readOwnerMessage(ctx.path, 0);
  const gone = await ctx.transcript.readOwnerMessage(`${ctx.path}.gone`, 0);

  expect([none, gone]).toStrictEqual([null, null]);
});

test('it reads nothing for a fixed range that ends past a file that was replaced by a shorter one', async () => {
  const ctx = setupTest();

  writeFileSync(ctx.path, buildAssistantLine('unrelated text'));

  const read = await ctx.transcript.readAgentText(ctx.path, 0, 5000);

  expect(read).toStrictEqual({ kind: 'missing' });
});
