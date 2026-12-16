import { expect, test } from 'bun:test';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { postToServer } from '@mindbutter/server/test-utils/post-to-server';
import { createTempDir } from '@zgeoff/testing/fs';
import { claimFreePorts, start } from '@zgeoff/testing/process';

test('it stops the daemon cleanly on SIGTERM, with exit code 0', async () => {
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

  const exitCode = await daemon.stop('SIGTERM');

  expect([exitCode, daemon.output()]).toStrictEqual([0, expect.stringContaining('stopped')]);
});
