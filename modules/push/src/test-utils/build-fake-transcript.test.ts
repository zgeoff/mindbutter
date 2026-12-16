import { test } from 'bun:test';
import { buildFakeTranscript } from './build-fake-transcript.ts';
import { resolveTranscriptContract } from './resolve-transcript-contract.ts';

function setupTest() {
  const fake = buildFakeTranscript();
  const path = '/home/ada/.claude/projects/kite/session-1.jsonl';

  return {
    transcript: fake.transcript,
    path,
    appendAgentText: (text: string) => Promise.resolve(fake.appendAgentText(path, text)),
    appendOwnerMessage: (text: string) => Promise.resolve(fake.appendOwnerMessage(path, text)),
    removeFile: () => {
      fake.removeFile(path);

      return Promise.resolve();
    },
  };
}

test.each(resolveTranscriptContract())('#buildFakeTranscript %s', async (_title, check) => {
  const ctx = setupTest();

  await check(ctx);
});
