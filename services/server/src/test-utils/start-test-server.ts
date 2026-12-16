import { join } from 'node:path';
import { getLogger } from '@logtape/logtape';
import { registerTestCleanup } from '@zgeoff/testing';
import { createTempDir } from '@zgeoff/testing/fs';
import { claimFreePorts } from '@zgeoff/testing/process';
import { startServer } from '../start-server.ts';

// Starts the daemon on a free port and a database in the test's own temp folder, and stops it when
// the test ends. `dbPath` is its database file. It logs to the sinks the test configured, if any.
export async function startTestServer() {
  const ports = claimFreePorts(1);
  const folder = createTempDir('mindbutter-test-server');
  const port = ports.take();
  const dbPath = join(folder.path, 'data', 'mindbutter.db');

  const server = await startServer({ port, dbPath }, { logger: getLogger(['mindbutter']) });

  registerTestCleanup(() => server.stop());

  return { server, port, dbPath, url: `http://127.0.0.1:${port}` };
}
