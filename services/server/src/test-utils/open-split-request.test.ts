import { expect, test } from 'bun:test';
import { openSplitRequest } from './open-split-request.ts';
import { startTestServer } from './start-test-server.ts';

test('it returns the status line of the answer once the rest of the body is sent', async () => {
  const server = await startTestServer();

  const request = await openSplitRequest({
    port: server.port,
    path: '/rpc/decisions/list',
    body: { json: {} },
  });

  const statusLine = await request.finish();

  expect(statusLine).toBe('HTTP/1.1 200 OK');
});
