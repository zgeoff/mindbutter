import { McpServer, WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/server';
import { ProcedureContract } from '@orpc/contract';
import { McpRegistrar, getMcpToolMeta } from '@orpc/mcp';
import { RPCHandler } from '@orpc/server/fetch';
import { Elysia } from 'elysia';
import type { createRouter } from '../router/create-router.ts';
import { pickRequestRefusal } from './pick-request-refusal.ts';

interface AppOptions {
  readonly router: ReturnType<typeof createRouter>;
  readonly port: number;
  readonly version: string;

  // Whether the daemon has begun to stop, and so takes no new call.
  readonly isStopping: () => boolean;

  // Counts a call in flight, and returns the function that ends the count.
  readonly trackCall: () => () => void;
}

// The daemon's HTTP app: the contract over RPC at /rpc and over MCP at /mcp. It refuses a request
// that carries an Origin header or a Host that isn't 127.0.0.1 or localhost on the daemon's port.
export function createApp(options: AppOptions) {
  const rpc = new RPCHandler(options.router);

  // Only a procedure with tool metadata becomes a tool, so attachSource never does.
  const registrar = new McpRegistrar(options.router, {
    filter: (procedure) =>
      procedure instanceof ProcedureContract && getMcpToolMeta(procedure) !== undefined,
  });

  return new Elysia()
    .onRequest((ctx) => {
      if (options.isStopping()) {
        return new Response('The daemon is stopping.', { status: 503 });
      }

      const refusal = pickRequestRefusal(
        { host: ctx.request.headers.get('host'), origin: ctx.request.headers.get('origin') },
        options.port,
      );

      return refusal === null ? undefined : new Response(refusal, { status: 403 });
    })
    .all(
      '/rpc/*',
      async (ctx) => {
        const endCall = options.trackCall();

        try {
          const result = await rpc.handle(ctx.request, { prefix: '/rpc', context: {} });

          return result.matched ? result.response : new Response('Not found', { status: 404 });
        } finally {
          endCall();
        }
      },
      { parse: 'none' },
    )
    .all(
      '/mcp',
      async (ctx) => {
        // The SDK answers a GET with an event stream that never ends, which would hold up a stop.
        if (ctx.request.method !== 'POST') {
          return new Response(null, { status: 405, headers: { allow: 'POST' } });
        }

        const endCall = options.trackCall();

        try {
          const server = new McpServer({ name: 'mindbutter', version: options.version });

          await registrar.register(server);

          const transport = new WebStandardStreamableHTTPServerTransport({
            sessionIdGenerator: undefined,
            enableJsonResponse: true,
          });

          await server.connect(transport);

          return await transport.handleRequest(ctx.request);
        } finally {
          endCall();
        }
      },
      { parse: 'none' },
    );
}
