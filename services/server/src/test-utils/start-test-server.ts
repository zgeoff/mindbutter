import { join } from 'node:path';
import { registerTestCleanup } from '@zgeoff/testing';
import { createTempDir } from '@zgeoff/testing/fs';
import { claimFreePorts } from '@zgeoff/testing/process';
import { startServer } from '../start-server.ts';

// Starts the daemon on a free port and a database in the test's own temp folder, and stops it when
// the test ends. `logs` holds what it logged, and `dbPath` is its database file.
export async function startTestServer() {
  const ports = claimFreePorts(1);
  const folder = createTempDir('mindbutter-test-server');
  const logs: string[] = [];
  const port = ports.take();
  const dbPath = join(folder.path, 'data', 'mindbutter.db');

  const server = await startServer(
    { port, dbPath },
    {
      writeLog: (text) => {
        logs.push(text);
      },
    },
  );

  registerTestCleanup(() => server.stop());

  return { server, port, dbPath, url: `http://127.0.0.1:${port}`, logs };
}
