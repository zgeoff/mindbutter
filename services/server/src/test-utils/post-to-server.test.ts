import { expect, test } from 'bun:test';
import { postToServer } from './post-to-server.ts';
import { startTestServer } from './start-test-server.ts';

test('it returns the status and the text of the answer', async () => {
  const server = await startTestServer();

  const answer = await postToServer({
    url: `${server.url}/rpc/decisions/list`,
    body: { json: {} },
  });

  expect(answer).toStrictEqual({ status: 200, text: expect.stringContaining('decisions') });
});
