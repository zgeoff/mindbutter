import { expect, test } from 'bun:test';
import type { contract } from '@mindbutter/contract';
import { ORPCError, createORPCClient } from '@orpc/client';
import { RPCLink } from '@orpc/client/fetch';
import type { ContractRouterClient } from '@orpc/contract';
import { buildMockRecordInput } from './test-utils/build-mock-record-input.ts';
import { callMcp } from './test-utils/call-mcp.ts';
import { postToServer } from './test-utils/post-to-server.ts';
import { startTestServer } from './test-utils/start-test-server.ts';

async function setupTest() {
  const started = await startTestServer();

  const rpcLink = new RPCLink({ origin: started.url, url: '/rpc' });

  const client: ContractRouterClient<typeof contract> = createORPCClient(rpcLink);

  return { ...started, client };
}

test('it records a decision over RPC and reads it back', async () => {
  const ctx = await setupTest();
  const written = await ctx.client.decisions.record(buildMockRecordInput());
  const read = await ctx.client.decisions.get({ decisionID: written.decisionID });

  expect([written.kind, written.version, read.state, read.versions[0]?.title]).toStrictEqual([
    'recorded',
    1,
    'current',
    buildMockRecordInput().title,
  ]);
});

test('it throws the typed error of a refusal over RPC', async () => {
  const ctx = await setupTest();

  const error = await ctx.client.decisions
    .get({ decisionID: 'dec_missing' })
    .catch((error_: unknown) => error_);

  expect(error).toBeInstanceOf(ORPCError);
  expect(error).toMatchObject({ code: 'NOT_FOUND', data: { decisionID: 'dec_missing' } });
});

test('it refuses a record that holds on a repo outside a repo', async () => {
  const ctx = await setupTest();

  const error = await ctx.client.decisions
    .record(buildMockRecordInput({ holds: 'repo' }))
    .catch((error_: unknown) => error_);

  expect(error).toMatchObject({ code: 'NO_REPO', data: { cwd: '/tmp' } });
});

test('it lists a recorded decision and builds an index that carries the session ID', async () => {
  const ctx = await setupTest();

  const input = buildMockRecordInput();

  await ctx.client.decisions.record(input);

  const listed = await ctx.client.decisions.list({});
  const index = await ctx.client.decisions.index({ cwd: input.cwd, sessionID: input.sessionID });

  expect([listed.decisions.length, index.text]).toStrictEqual([
    1,
    expect.stringContaining(input.sessionID),
  ]);
});

test('it refuses a request that carries an Origin header', async () => {
  const ctx = await setupTest();

  const answer = await postToServer({
    url: `${ctx.url}/rpc/decisions/list`,
    headers: { origin: 'https://evil.example' },
    body: { json: {} },
  });

  expect(answer.status).toBe(403);
});

test('it refuses a request for another Host', async () => {
  const ctx = await setupTest();

  const answer = await postToServer({
    url: `${ctx.url}/rpc/decisions/list`,
    headers: { host: 'evil.example' },
    body: { json: {} },
  });

  expect(answer.status).toBe(403);
});

test('it serves as MCP tools every procedure but attachSource', async () => {
  const ctx = await setupTest();
  const result = await callMcp({ url: ctx.url, method: 'tools/list', params: {} });

  expect(result).toMatchObject({
    tools: [
      { name: 'mindbutter_decisions_record' },
      { name: 'mindbutter_decisions_correct' },
      { name: 'mindbutter_decisions_retract' },
      { name: 'mindbutter_decisions_get' },
      { name: 'mindbutter_decisions_list' },
      { name: 'mindbutter_decisions_search' },
      { name: 'mindbutter_decisions_index' },
    ],
  });
});

test('it records a decision through the MCP record tool', async () => {
  const ctx = await setupTest();

  const result = await callMcp({
    url: ctx.url,
    method: 'tools/call',
    params: { name: 'mindbutter_decisions_record', arguments: buildMockRecordInput() },
  });

  expect(result).toMatchObject({ structuredContent: { kind: 'recorded', version: 1 } });
});

test('it stops by refusing connections', async () => {
  const ctx = await setupTest();

  await ctx.server.stop();

  const answer = await postToServer({ url: `${ctx.url}/rpc/decisions/list`, body: {} }).catch(
    (error: unknown) => error,
  );

  expect(answer).toBeInstanceOf(Error);
});
