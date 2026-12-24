import { expect, test } from 'bun:test';
import { readShortReplyLines } from './read-short-reply-lines.ts';
import { buildAgentRow } from './test-utils/build-agent-row.ts';
import { buildStubAPI } from './test-utils/build-stub-api.ts';

test('it shows the model the last 2000 characters of the agent message', async () => {
  const stub = buildStubAPI();
  const reply = { id: 'u1', text: 'yes', agentRowsBefore: 1 };

  await readShortReplyLines(stub.$, [[reply]], [buildAgentRow(`start${'a'.repeat(2000)}`)]);

  expect(stub.completions[0]?.prompt).toContain(`<agent>…${'a'.repeat(2000)}</agent>`);
});
