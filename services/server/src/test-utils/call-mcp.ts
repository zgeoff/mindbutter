import { z } from 'zod';
import { postToServer } from './post-to-server.ts';

interface McpCall {
  readonly url: string;
  readonly method: string;
  readonly params: unknown;
}

const answerSchema = z.object({ result: z.unknown() });

// Calls an MCP method on the daemon over streamable HTTP, and returns the JSON-RPC result.
export async function callMcp(call: McpCall): Promise<unknown> {
  const answer = await postToServer({
    url: `${call.url}/mcp`,
    headers: { accept: 'application/json, text/event-stream' },
    body: { jsonrpc: '2.0', id: 1, method: call.method, params: call.params },
  });

  return answerSchema.parse(JSON.parse(answer.text)).result;
}
