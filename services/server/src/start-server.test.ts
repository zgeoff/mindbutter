import { expect, onTestFinished, test } from 'bun:test';
import { readdirSync, readlinkSync } from 'node:fs';
import { join } from 'node:path';
import { configureSync, getLogger, resetSync } from '@logtape/logtape';
import type { contract } from '@mindbutter/contract';
import { buildMockStoredVersion } from '@mindbutter/decisions/test-utils/build-mock-stored-version';
import { resolveModelDir } from '@mindbutter/encoder-onnx';
import { probeModelPresent } from '@mindbutter/encoder-onnx/test-utils/probe-model-present';
import { createSQLiteStore } from '@mindbutter/store-sqlite';
import { buildAssistantLine } from '@mindbutter/transcript-file/test-utils/build-assistant-line';
import { ORPCError, createORPCClient } from '@orpc/client';
import { RPCLink } from '@orpc/client/fetch';
import type { ContractRouterClient } from '@orpc/contract';
import { createTempDir } from '@zgeoff/testing/fs';
import { z } from 'zod';
import { startServer } from './start-server.ts';
import { buildMockRecordInput } from './test-utils/build-mock-record-input.ts';
import { callMcp } from './test-utils/call-mcp.ts';
import { openSplitRequest } from './test-utils/open-split-request.ts';
import { postToServer } from './test-utils/post-to-server.ts';
import { startTestServer } from './test-utils/start-test-server.ts';

async function setupTest() {
  const started = await startTestServer();

  const folder = createTempDir('mindbutter-test-transcript');
  const transcriptPath = join(folder.path, 'session.jsonl');

  const rpcLink = new RPCLink({ origin: started.url, url: '/rpc' });

  const client: ContractRouterClient<typeof contract> = createORPCClient(rpcLink);

  // Another session than the writer's, as a check skips a version its own session wrote.
  const check = {
    sessionID: 'f3a9c2d1-7b6e-4e1a-8c5d-2e9b4a7f6c03',
    cwd: buildMockRecordInput().cwd,
    transcriptPath,
    moment: 'tool' as const,
    prompt: null,
  };

  return { ...started, client, check, transcriptPath };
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

test('it corrects a decision to a new version that read-back shows', async () => {
  const ctx = await setupTest();

  const input = buildMockRecordInput();

  const written = await ctx.client.decisions.record(input);

  const corrected = await ctx.client.decisions.correct({
    cwd: input.cwd,
    sessionID: input.sessionID,
    agent: input.agent,
    decisionID: written.decisionID,
    latestVersion: written.version,
    changes: { title: 'Release notes list each user-visible change' },
    reason: 'The owner reworded the title.',
  });

  const read = await ctx.client.decisions.get({ decisionID: written.decisionID });

  expect([corrected.kind, corrected.version, read.versions.at(-1)?.title]).toStrictEqual([
    'corrected',
    2,
    'Release notes list each user-visible change',
  ]);
});

test('it refuses a correction of a stale version with the current one', async () => {
  const ctx = await setupTest();

  const input = buildMockRecordInput();

  const written = await ctx.client.decisions.record(input);

  const error = await ctx.client.decisions
    .correct({
      cwd: input.cwd,
      sessionID: input.sessionID,
      agent: input.agent,
      decisionID: written.decisionID,
      latestVersion: 7,
      changes: { title: 'Other' },
      reason: 'A typo.',
    })
    .catch((error_: unknown) => error_);

  expect(error).toMatchObject({
    code: 'STALE_VERSION',
    data: { decisionID: written.decisionID, current: 1 },
  });
});

test('it retracts a decision, then refuses to retract it again', async () => {
  const ctx = await setupTest();

  const input = buildMockRecordInput();

  const written = await ctx.client.decisions.record(input);

  const retract = {
    cwd: input.cwd,
    sessionID: input.sessionID,
    agent: input.agent,
    decisionID: written.decisionID,
    latestVersion: 2,
    reason: 'An agent chose this; the owner never did.',
  };

  const retracted = await ctx.client.decisions.retract({ ...retract, latestVersion: 1 });
  const read = await ctx.client.decisions.get({ decisionID: written.decisionID });
  const again = await ctx.client.decisions.retract(retract).catch((error_: unknown) => error_);

  expect([retracted.kind, read.state]).toStrictEqual(['retracted', 'retracted']);
  expect(again).toMatchObject({ code: 'ALREADY_RETRACTED' });
});

test('it refuses to correct a retracted decision unless it is restored', async () => {
  const ctx = await setupTest();

  const input = buildMockRecordInput();

  const written = await ctx.client.decisions.record(input);

  await ctx.client.decisions.retract({
    cwd: input.cwd,
    sessionID: input.sessionID,
    agent: input.agent,
    decisionID: written.decisionID,
    latestVersion: 1,
    reason: 'An agent chose this; the owner never did.',
  });

  const correct = {
    cwd: input.cwd,
    sessionID: input.sessionID,
    agent: input.agent,
    decisionID: written.decisionID,
    latestVersion: 2,
    changes: { title: 'Restored title' },
    reason: 'The owner did choose this.',
  };

  const refused = await ctx.client.decisions.correct(correct).catch((error_: unknown) => error_);
  const restored = await ctx.client.decisions.correct({ ...correct, restore: true });
  const read = await ctx.client.decisions.get({ decisionID: written.decisionID });

  expect(refused).toMatchObject({ code: 'RETRACTED' });
  expect([restored.kind, read.state]).toStrictEqual(['corrected', 'current']);
});

test('it searches the recorded decisions by a word of their title', async () => {
  const ctx = await setupTest();

  const input = buildMockRecordInput();

  const written = await ctx.client.decisions.record(input);

  const found = await ctx.client.decisions.search({
    cwd: input.cwd,
    sessionID: input.sessionID,
    query: 'release',
  });

  expect(found).toStrictEqual({
    searchMode: 'keyword',
    unencoded: 0,
    hits: [
      {
        decisionID: written.decisionID,
        title: input.title,
        holds: 'everywhere',
        where: { repo: null, branch: null, sessionID: input.sessionID },
        state: 'current',
        version: 1,
        recordedAt: expect.any(String),
        holdsHere: true,
        snippet: input.title,
      },
    ],
  });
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

test('it answers the MCP initialize call a client sends first', async () => {
  const ctx = await setupTest();

  const result = await callMcp({
    url: ctx.url,
    method: 'initialize',
    params: {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'test-client', version: '1.0.0' },
    },
  });

  expect(result).toMatchObject({ serverInfo: { name: 'mindbutter' } });
});

test.each([['GET'], ['DELETE']])('it refuses a %s of /mcp and names POST', async (method) => {
  const request = new AbortController();

  // Registered before the daemon's own cleanup, whose stop would wait for an open stream.
  onTestFinished(() => {
    request.abort();
  });

  const ctx = await setupTest();

  const answer = await fetch(`${ctx.url}/mcp`, {
    method,
    headers: { accept: 'text/event-stream' },
    signal: request.signal,
  });

  expect([answer.status, answer.headers.get('allow')]).toStrictEqual([405, 'POST']);
});

test('it serves as MCP tools the procedures with tool metadata, and no hook procedure', async () => {
  const ctx = await setupTest();
  const result = await callMcp({ url: ctx.url, method: 'tools/list', params: {} });

  const toolSchema = z.object({ name: z.string() });
  const listed = z.object({ tools: z.array(toolSchema) }).parse(result);
  const names = listed.tools.map((tool) => tool.name);

  expect(names).toStrictEqual([
    'mindbutter_decisions_record',
    'mindbutter_decisions_correct',
    'mindbutter_decisions_retract',
    'mindbutter_decisions_get',
    'mindbutter_decisions_list',
    'mindbutter_decisions_search',
    'mindbutter_decisions_index',
    'mindbutter_pushes_list',
  ]);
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

test('it stores no triggers for a record through the MCP tool that leaves them out', async () => {
  const ctx = await setupTest();

  const { triggers: _, ...input } = buildMockRecordInput();

  await callMcp({
    url: ctx.url,
    method: 'tools/call',
    params: { name: 'mindbutter_decisions_record', arguments: input },
  });

  const listed = await ctx.client.decisions.list({});

  const read = await ctx.client.decisions.get({
    decisionID: listed.decisions[0]?.decisionID ?? '',
  });

  expect(read.versions[0]?.triggers).toStrictEqual([]);
});

test('it stops by refusing connections', async () => {
  const ctx = await setupTest();

  await ctx.server.stop();

  const answer = await postToServer({ url: `${ctx.url}/rpc/decisions/list`, body: {} }).catch(
    (error: unknown) => error,
  );

  expect(answer).toBeInstanceOf(Error);
});

test('it stops while an MCP client holds the answer to its GET of /mcp', async () => {
  const request = new AbortController();

  // Registered before the daemon's own cleanup, whose stop would wait for an open stream.
  onTestFinished(() => {
    request.abort();
  });

  const ctx = await setupTest();

  const answer = await fetch(`${ctx.url}/mcp`, {
    headers: { accept: 'text/event-stream' },
    signal: request.signal,
  });

  await ctx.server.stop();

  const refused = await fetch(`${ctx.url}/mcp`).catch((error: unknown) => error);

  expect([await answer.text(), refused]).toStrictEqual(['', expect.any(Error)]);
});

test('it answers a call whose body is still arriving when it is told to stop', async () => {
  const ctx = await setupTest();

  const request = await openSplitRequest({
    port: ctx.port,
    path: '/rpc/decisions/list',
    body: { json: {} },
  });

  const stopped = ctx.server.stop();

  const statusLine = await request.finish();

  await stopped;

  expect(statusLine).toBe('HTTP/1.1 200 OK');
});

test('it closes the database when the port is taken', async () => {
  const ctx = await setupTest();

  const folder = createTempDir('mindbutter-test-taken');
  const dbPath = join(folder.path, 'data', 'taken.db');

  const refused = await startServer(
    { port: ctx.port, dbPath, modelDir: null },
    { logger: getLogger(['mindbutter']) },
  ).catch((error: unknown) => error);

  const open = readdirSync('/proc/self/fd').filter((fd) => {
    try {
      return readlinkSync(`/proc/self/fd/${fd}`).startsWith(dbPath);
    } catch {
      return false;
    }
  });

  expect([refused instanceof Error, open]).toStrictEqual([true, []]);
});

test('it searches the recorded decisions by a word of their decision text', async () => {
  const ctx = await setupTest();

  const input = buildMockRecordInput({
    title: 'Color choice',
    decision: 'Use teal in the footer',
    triggers: [],
    ownerWords: 'Pick the colors.',
  });

  const written = await ctx.client.decisions.record(input);

  const found = await ctx.client.decisions.search({
    cwd: input.cwd,
    sessionID: input.sessionID,
    query: 'teal',
  });

  expect(found).toStrictEqual({
    searchMode: 'keyword',
    unencoded: 0,
    hits: [
      {
        decisionID: written.decisionID,
        title: 'Color choice',
        holds: 'everywhere',
        where: { repo: null, branch: null, sessionID: input.sessionID },
        state: 'current',
        version: 1,
        recordedAt: expect.any(String),
        holdsHere: true,
        snippet: 'Use teal in the footer',
      },
    ],
  });
});

test.each([
  ['an empty session ID', { sessionID: '' }, 'Release notes name each change a user can see', []],
  [
    'line separators in its title and trigger',
    { sessionID: 's1' },
    'one\u2028two',
    ['three\u2029four'],
  ],
])(
  'it reads back a stored decision with %s, which the input rules now refuse',
  async (_name, session, title, triggers) => {
    const ctx = await setupTest();
    const sqlite = await createSQLiteStore(ctx.dbPath, getLogger(['mindbutter', 'test']));

    onTestFinished(() => sqlite.close());

    const stored = buildMockStoredVersion({
      decisionID: 'dec_legacy01',
      title,
      triggers,
      writer: { ...buildMockStoredVersion().writer, ...session },
      where: { repo: null, branch: null, ...session },
    });

    await sqlite.store.transact((tx) => tx.appendVersion(stored, 'legacy-request'));

    const { decisionID, ...fields } = stored;

    const read = await ctx.client.decisions.get({ decisionID });
    const listed = await ctx.client.decisions.list({});

    expect(read).toStrictEqual({
      decisionID,
      where: stored.where,
      state: 'current',
      replacedBy: [],
      versions: [
        {
          ...fields,
          rejected: [...fields.rejected],
          replaces: [...fields.replaces],
          triggers: [...fields.triggers],
          transcript: null,
        },
      ],
    });

    expect(listed).toStrictEqual({
      decisions: [
        {
          decisionID,
          title,
          holds: stored.holds,
          where: stored.where,
          state: 'current',
          version: 1,
          recordedAt: stored.writer.writtenAt,
        },
      ],
    });
  },
);

test('it keeps logging to the sinks its caller set after a second start fails', async () => {
  const messages: string[] = [];

  configureSync({
    reset: true,
    sinks: {
      records: (record) => {
        messages.push(record.message.join(''));
      },
    },
    loggers: [
      { category: 'mindbutter', sinks: ['records'], lowestLevel: 'info' },
      { category: ['logtape', 'meta'], sinks: [] },
    ],
  });

  onTestFinished(() => {
    resetSync();
  });

  const ctx = await setupTest();

  const folder = createTempDir('mindbutter-test-second');

  await startServer(
    { port: ctx.port, dbPath: join(folder.path, 'second.db'), modelDir: null },
    { logger: getLogger(['mindbutter']) },
  ).catch((error: unknown) => error);

  await ctx.server.stop();

  expect(messages).toContain('mindbutter serve stopped');
});

test('it pushes a decision whose phrase the agent wrote, then none again once it was delivered', async () => {
  const ctx = await setupTest();

  const input = buildMockRecordInput({ triggers: ['changelog entry'] });

  await ctx.client.decisions.record(input);

  await Bun.write(
    ctx.transcriptPath,
    buildAssistantLine('I will add a changelog entries section.'),
  );

  const first = await ctx.client.pushes.check(ctx.check);

  await ctx.client.pushes.delivered({ checkID: first.checkID });

  await Bun.write(
    ctx.transcriptPath,
    buildAssistantLine('I will add a changelog entries section.') +
      buildAssistantLine('One more changelog entry.'),
  );

  const second = await ctx.client.pushes.check(ctx.check);

  expect([first.pushed.length, first.context, second]).toStrictEqual([
    1,
    expect.stringContaining('Release notes name each change a user can see'),
    { checkID: expect.any(String), context: null, pushed: [] },
  ]);
});

test('it pushes a delivered decision again after the session starts again', async () => {
  const ctx = await setupTest();

  const input = buildMockRecordInput({ triggers: ['changelog entry'] });

  await ctx.client.decisions.record(input);
  await Bun.write(ctx.transcriptPath, buildAssistantLine('A changelog entry.'));

  const first = await ctx.client.pushes.check(ctx.check);

  await ctx.client.pushes.delivered({ checkID: first.checkID });
  await ctx.client.pushes.sessionStarted({ sessionID: ctx.check.sessionID });

  await Bun.write(
    ctx.transcriptPath,
    buildAssistantLine('A changelog entry.') + buildAssistantLine('Another changelog entry.'),
  );

  const second = await ctx.client.pushes.check(ctx.check);

  expect(second.pushed).toStrictEqual(first.pushed);
});

test('it lists the push log over RPC and over MCP, with the excerpt of the match', async () => {
  const ctx = await setupTest();

  const input = buildMockRecordInput({ triggers: ['changelog entry'] });

  await ctx.client.decisions.record(input);
  await Bun.write(ctx.transcriptPath, buildAssistantLine('A changelog entry.'));

  const checked = await ctx.client.pushes.check(ctx.check);
  const listed = await ctx.client.pushes.list({ sessionID: ctx.check.sessionID });

  const mcp = await callMcp({
    url: ctx.url,
    method: 'tools/call',
    params: { name: 'mindbutter_pushes_list', arguments: { matchedOnly: true } },
  });

  expect(listed.checks[0]).toMatchObject({
    checkID: checked.checkID,
    matches: [{ phrase: 'changelog entry', excerpt: 'A changelog entry.', outcome: 'prepared' }],
  });

  expect(mcp).toMatchObject({ structuredContent: { checks: [{ checkID: checked.checkID }] } });
});

const isModelMissing = !(await probeModelPresent(process.env));

test('it starts with no encoder, logs why, and searches by keywords when the model files are missing', async () => {
  const messages: string[] = [];

  configureSync({
    reset: true,
    sinks: {
      records: (record) => {
        messages.push(record.message.join(''));
      },
    },
    loggers: [
      { category: 'mindbutter', sinks: ['records'], lowestLevel: 'info' },
      { category: ['logtape', 'meta'], sinks: [] },
    ],
  });

  onTestFinished(() => {
    resetSync();
  });

  const emptyModelDir = createTempDir('mindbutter-test-model');

  const started = await startTestServer(emptyModelDir.path);

  const client = started.client;
  const input = buildMockRecordInput();

  await client.decisions.record(input);

  const found = await client.decisions.search({
    cwd: input.cwd,
    sessionID: input.sessionID,
    query: 'release',
  });

  expect([found.searchMode, found.hits.length, messages.join('\n')]).toStrictEqual([
    'keyword',
    1,
    expect.stringContaining('The encoder did not start, so search ranks by keywords only'),
  ]);
});

test.skipIf(isModelMissing)(
  'it finds a decision by a query in different words when the model is loaded',
  async () => {
    const started = await startTestServer(resolveModelDir(process.env));

    const client = started.client;

    const input = buildMockRecordInput({
      title: 'Announce each release in the changelog',
      decision: 'Every release gets a changelog entry that lists what changed for users.',
      why: 'Users read the changelog to decide whether to upgrade.',
      rejected: [],
      triggers: [],
    });

    await client.decisions.record(input);

    const found = await client.decisions.search({
      cwd: input.cwd,
      sessionID: input.sessionID,
      query: 'what should we tell people about a new version',
    });

    expect([found.searchMode, found.hits.map((hit) => hit.title)]).toStrictEqual([
      'hybrid',
      [input.title],
    ]);
  },
);
