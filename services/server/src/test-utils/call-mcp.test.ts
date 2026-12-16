import { expect, test } from 'bun:test';
import { callMcp } from './call-mcp.ts';
import { startTestServer } from './start-test-server.ts';

test('it returns the result of an MCP method', async () => {
  const server = await startTestServer();
  const result = await callMcp({ url: server.url, method: 'ping', params: {} });

  expect(result).toStrictEqual({});
});
