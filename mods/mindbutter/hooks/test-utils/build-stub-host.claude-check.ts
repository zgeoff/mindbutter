import { expect, test } from 'claude-code/testing';
import { buildStubHost } from './build-stub-host.ts';

test('#buildStubHost answers a compaction with a summary and records what it was handed', async ($, on) => {
  const host = buildStubHost(on);

  const result = await $.session.compact({
    trigger: 'auto',
    agentId: 'agent-1',
    messages: [{ role: 'user', text: 'hello', toolUses: [] }],
  });

  expect({ result, summarised: host.summarised }).toStrictEqual({
    result: { messages: [{ role: 'user', text: 'The summary.', toolUses: [] }] },
    summarised: [[{ role: 'user', text: 'hello', toolUses: [] }]],
  });
});
