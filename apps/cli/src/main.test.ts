import { expect, onTestFinished, test } from 'bun:test';
import { join } from 'node:path';
import { openSplitRequest } from '@mindbutter/server/test-utils/open-split-request';
import { postToServer } from '@mindbutter/server/test-utils/post-to-server';
import { createTestStoreDatabase } from '@mindbutter/store-sqlite/test-utils/create-test-store-database';
import { startStoreLock } from '@mindbutter/store-sqlite/test-utils/start-store-lock';
import { waitFor } from '@zgeoff/testing';
import { createTempDir } from '@zgeoff/testing/fs';
import { claimFreePorts, start } from '@zgeoff/testing/process';
import { z } from 'zod';
import { readTestBinary } from './test-utils/read-test-binary.ts';

interface HookRun {
  readonly port: number;
  readonly closeStdin: boolean;

  // The hook to run, `session-start` when left out, and the JSON it gets on stdin.
  readonly hook?: string;
  readonly stdin?: unknown;

  // The database file, a missing one in the test's folder when left out.
  readonly dbPath?: string;
}

async function setupTest() {
  const folder = createTempDir('mindbutter-test-main');
  const port = claimFreePorts(1).take();

  const binary = await readTestBinary();

  // Starts the daemon from the binary, on the port that `port` holds.
  const startDaemon = () =>
    start([binary, 'serve'], {
      cwd: folder.path,
      port,
      env: {
        MINDBUTTER_TEST_EXIT_FILE: join(folder.path, 'daemon-exit.json'),
        MINDBUTTER_PORT: String(port),
        MINDBUTTER_DB: join(folder.path, 'mindbutter.db'),
      },
      ready: {
        check: async () => {
          const answer = await postToServer({
            url: `http://127.0.0.1:${port}/rpc/decisions/list`,
            body: { json: {} },
          }).catch(() => ({ status: 0, text: '' }));

          return answer.status === 200;
        },
      },
    });

  // Runs one of the compiled binary's hooks as the agent does. Its `elapsedMs` is the time the hook
  // ran by its own clock, which its time limits count from, so the time to start the process is left
  // out. `lastResortExit` says whether the 900 ms last-resort exit ended it.
  const runHook = async (run: HookRun) => {
    const exitFile = join(folder.path, 'hook-exit.json');

    const child = Bun.spawn([binary, 'hook', run.hook ?? 'session-start'], {
      cwd: folder.path,
      env: {
        PATH: process.env['PATH'] ?? '',
        MINDBUTTER_TEST_EXIT_FILE: exitFile,
        HOME: folder.path,
        MINDBUTTER_PORT: String(run.port),
        MINDBUTTER_DB: run.dbPath ?? join(folder.path, 'mindbutter.db'),
      },
      stdin: 'pipe',
      stdout: 'pipe',
      stderr: 'pipe',
    });

    await child.stdin.write(JSON.stringify(run.stdin ?? { session_id: 's1', cwd: folder.path }));

    await (run.closeStdin ? child.stdin.end() : child.stdin.flush());

    const exitCode = await child.exited;
    const exitText = await Bun.file(exitFile).text();

    const exit = z
      .object({ ranMs: z.number(), lastResortExit: z.boolean() })
      .parse(JSON.parse(exitText));

    const stdout = await new Response(child.stdout).text();

    await child.stdin.end();

    return { exitCode, elapsedMs: exit.ranMs, lastResortExit: exit.lastResortExit, stdout };
  };

  return { startDaemon, port, runHook, stateHome: join(folder.path, '.local', 'state') };
}

test('it stops the daemon cleanly on SIGTERM, with exit code 0 and its stop logged', async () => {
  const ctx = await setupTest();
  const daemon = await ctx.startDaemon();
  const exitCode = await daemon.stop('SIGTERM');

  expect([exitCode, daemon.output()]).toStrictEqual([
    0,
    expect.stringContaining('mindbutter serve stopped'),
  ]);
});

test('it answers a call whose body is still arriving after SIGTERM makes it refuse new calls', async () => {
  const ctx = await setupTest();
  const daemon = await ctx.startDaemon();

  const request = await openSplitRequest({
    port: ctx.port,
    path: '/rpc/decisions/list',
    body: { json: {} },
  });

  const exited = daemon.stop('SIGTERM');

  await waitFor(async () => {
    const answer = await postToServer({
      url: `http://127.0.0.1:${ctx.port}/rpc/decisions/list`,
      body: { json: {} },
    });

    expect(answer.status).toBe(503);
  });

  const statusLine = await request.finish();
  const exitCode = await exited;

  expect([exitCode, statusLine]).toStrictEqual([0, 'HTTP/1.1 200 OK']);
});

test('it exits on its own time limit, not the last-resort exit, when the caller holds stdin open', async () => {
  const ctx = await setupTest();
  const hook = await ctx.runHook({ port: claimFreePorts(1).take(), closeStdin: false });

  expect([hook.exitCode, hook.lastResortExit, hook.stdout]).toStrictEqual([
    0,
    false,
    expect.stringContaining('mindbutter is unavailable: it did not answer within 500 ms.'),
  ]);
});

test('it exits on its own time limit, not the last-resort exit, when the daemon never answers', async () => {
  const ctx = await setupTest();

  const daemon = Bun.serve({ port: 0, fetch: () => new Promise<Response>(() => {}) });

  onTestFinished(() => daemon.stop(true));

  const hook = await ctx.runHook({
    port: daemon.port ?? 0,
    closeStdin: true,
  });

  // Git runs before the store is read, so a slow git leaves the hook to answer on its time limit.
  const answer = expect.stringMatching(/Everywhere\n\(none\)|it did not answer within 500 ms\.$/u);

  expect([hook.exitCode, hook.lastResortExit, JSON.parse(hook.stdout)]).toStrictEqual([
    0,
    false,
    { hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: answer } },
  ]);
});

test('it exits by itself inside a second, with one line that says why, when the daemon never answers and the file is locked', async () => {
  const ctx = await setupTest();
  const dbPath = await createTestStoreDatabase();

  await startStoreLock(dbPath);

  const daemon = Bun.serve({ port: 0, fetch: () => new Promise<Response>(() => {}) });

  onTestFinished(() => daemon.stop(true));

  const hook = await ctx.runHook({ port: daemon.port ?? 0, closeStdin: true, dbPath });

  // Git runs before the store is read, so a slow git leaves the hook to answer on its time limit.
  const reason = expect.toBeOneOf([
    'mindbutter is unavailable: the daemon is down and the index did not build: database is locked',
    'mindbutter is unavailable: it did not answer within 500 ms.',
  ]);

  expect([
    hook.exitCode,
    hook.lastResortExit,
    hook.elapsedMs < 1000,
    JSON.parse(hook.stdout),
  ]).toStrictEqual([
    0,
    false,
    true,
    { hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: reason } },
  ]);
});

test.each([['user-prompt-submit'], ['post-tool-use']])(
  'it prints {}, logs a line and exits inside a second when the daemon never answers the %s hook',
  async (name) => {
    const ctx = await setupTest();

    const daemon = Bun.serve({ port: 0, fetch: () => new Promise<Response>(() => {}) });

    onTestFinished(() => daemon.stop(true));

    const hook = await ctx.runHook({
      hook: name,
      port: daemon.port ?? 0,
      closeStdin: true,
      stdin: {
        session_id: 's1',
        cwd: '/tmp',
        transcript_path: '/tmp/t.jsonl',
        prompt: 'add a changelog entry',
        tool_name: 'Bash',
        tool_use_id: 'toolu_1',
      },
    });

    const log = await Bun.file(join(ctx.stateHome, 'mindbutter', 'hook.log')).text();

    expect([hook.exitCode, hook.elapsedMs < 1000, hook.stdout, log]).toStrictEqual([
      0,
      true,
      '{}\n',
      expect.stringContaining(`${name} it did not answer within 1 second`),
    ]);
  },
);

test('it exits within a second of its start when the daemon pushes and then never takes the delivery', async () => {
  const ctx = await setupTest();

  const daemon = Bun.serve({
    port: 0,
    fetch: (request) =>
      new URL(request.url).pathname === '/rpc/pushes/check'
        ? Response.json({
            json: {
              checkID: 'chk_1',
              context: 'mindbutter: add a changelog entry',
              pushed: ['dec_1'],
            },
          })
        : new Promise<Response>(() => {}),
  });

  onTestFinished(() => daemon.stop(true));

  const hook = await ctx.runHook({
    hook: 'user-prompt-submit',
    port: daemon.port ?? 0,
    closeStdin: true,
    stdin: {
      session_id: 's1',
      cwd: '/tmp',
      transcript_path: '/tmp/t.jsonl',
      prompt: 'add a changelog entry',
    },
  });

  expect([hook.exitCode, hook.elapsedMs < 1000, JSON.parse(hook.stdout)]).toStrictEqual([
    0,
    true,
    {
      hookSpecificOutput: {
        hookEventName: 'UserPromptSubmit',
        additionalContext: 'mindbutter: add a changelog entry',
      },
    },
  ]);
});
