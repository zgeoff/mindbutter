import { expect, onTestFinished, test } from 'bun:test';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readTranscript } from './read-transcript.ts';

test('it counts a request written as two rows once, and finds when the message was typed', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mindbutter-report-'));

  onTestFinished(() => rm(directory, { recursive: true, force: true }));

  const request = JSON.stringify({
    type: 'assistant',
    timestamp: '2026-03-01T10:00:00.000Z',
    message: { id: 'msg-1', model: 'claude-sonnet-5-6' },
  });

  const typed = JSON.stringify({
    type: 'user',
    uuid: 'u1',
    timestamp: '2026-03-01T09:00:00.000Z',
  });

  await writeFile(join(directory, 't.jsonl'), `${typed}\n${request}\n${request}\n`);

  const transcript = await readTranscript(join(directory, 't.jsonl'), 'u1');

  expect(transcript).toStrictEqual({
    requests: [
      {
        model: 'claude-sonnet-5-6',
        atMs: Date.parse('2026-03-01T10:00:00.000Z'),
        promptTokens: 0,
      },
    ],
    typedAtMs: Date.parse('2026-03-01T09:00:00.000Z'),
  });
});
