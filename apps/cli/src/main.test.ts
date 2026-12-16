import { expect, test } from 'bun:test';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openSplitRequest } from '@mindbutter/server/test-utils/open-split-request';
import { postToServer } from '@mindbutter/server/test-utils/post-to-server';
import { waitFor } from '@zgeoff/testing';
import { createTempDir } from '@zgeoff/testing/fs';
import { claimFreePorts, start } from '@zgeoff/testing/process';

async function setupTest() {
  const folder = createTempDir('mindbutter-test-main');
  const port = claimFreePorts(1).take();

  const daemon = await start(['bun', 'src/main.ts', 'serve'], {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    port,
    env: {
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

  return { daemon, port };
}

test('it stops the daemon cleanly on SIGTERM, with exit code 0 and its stop logged', async () => {
  const ctx = await setupTest();
  const exitCode = await ctx.daemon.stop('SIGTERM');

  expect([exitCode, ctx.daemon.output()]).toStrictEqual([
    0,
    expect.stringContaining('mindbutter serve stopped'),
  ]);
});

test('it answers a call whose body is still arriving after SIGTERM makes it refuse new calls', async () => {
  const ctx = await setupTest();

  const request = await openSplitRequest({
    port: ctx.port,
    path: '/rpc/decisions/list',
    body: { json: {} },
  });

  const exited = ctx.daemon.stop('SIGTERM');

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
