import { getLogger } from '@logtape/logtape';
import type { contract } from '@mindbutter/contract';
import type { ServerConfig, ServerHandle } from '@mindbutter/server';
import type { ExtraCommand } from '@zgeoff/orpc-cli';
import type { CLIDeps } from '../types.ts';

// `mindbutter serve`: runs the daemon until the process is asked to stop, then stops it cleanly.
// The daemon logs to the sinks the entry point set.
export function buildServeCommand(
  deps: Pick<CLIDeps, 'env' | 'waitForStopSignal'>,
): ExtraCommand<typeof contract> {
  return {
    description:
      'Runs the daemon: RPC at /rpc and MCP at /mcp on 127.0.0.1, on $MINDBUTTER_PORT (default 4917).',
    args: {},
    run: async () => {
      // Every hook loads this file too, and the daemon's own imports would eat into a hook's time
      // limit, so only `serve` loads them.
      const daemon = await import('@mindbutter/server');

      const config = daemon.parseServerConfig(deps.env);

      if (config.kind === 'refused') {
        return { kind: 'usage', message: config.message };
      }

      const started = await startOrRefuse(config.config, () =>
        daemon.startServer(config.config, { logger: getLogger(['mindbutter']) }),
      );

      if (started.kind === 'refused') {
        return { kind: 'unavailable', message: started.message };
      }

      const server = started.server;

      await deps.waitForStopSignal();
      await server.stop();

      return { kind: 'ok', output: { stopped: true }, human: 'Stopped.' };
    },
  };
}

type Started =
  | { readonly kind: 'started'; readonly server: ServerHandle }
  | { readonly kind: 'refused'; readonly message: string };

async function startOrRefuse(
  config: ServerConfig,
  start: () => Promise<ServerHandle>,
): Promise<Started> {
  try {
    return { kind: 'started', server: await start() };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);

    return {
      kind: 'refused',
      message: `The daemon could not start on port ${config.port}: ${reason}`,
    };
  }
}
