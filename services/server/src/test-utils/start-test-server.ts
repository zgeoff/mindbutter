import { join } from 'node:path';
import { getLogger } from '@logtape/logtape';
import type { contract } from '@mindbutter/contract';
import { createORPCClient } from '@orpc/client';
import { RPCLink } from '@orpc/client/fetch';
import type { ContractRouterClient } from '@orpc/contract';
import { registerTestCleanup } from '@zgeoff/testing';
import { createTempDir } from '@zgeoff/testing/fs';
import { claimFreePorts } from '@zgeoff/testing/process';
import { startServer } from '../start-server.ts';

// Starts the daemon on a free port and a database in the test's own temp folder, and stops it when
// the test ends. `dbPath` is its database file, and `client` calls it over RPC. With no `modelDir` it loads no encoder. It logs to the sinks the test configured, if any.
export async function startTestServer(modelDir: string | null = null) {
  const ports = claimFreePorts(1);
  const folder = createTempDir('mindbutter-test-server');
  const port = ports.take();
  const dbPath = join(folder.path, 'data', 'mindbutter.db');

  const server = await startServer(
    { port, dbPath, modelDir },
    { logger: getLogger(['mindbutter']) },
  );

  registerTestCleanup(() => server.stop());

  const url = `http://127.0.0.1:${port}`;

  const client: ContractRouterClient<typeof contract> = createORPCClient(
    new RPCLink({ origin: url, url: '/rpc' }),
  );

  return { server, port, dbPath, url, client };
}
