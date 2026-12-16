import type { contract } from '@mindbutter/contract';
import { createORPCClient } from '@orpc/client';
import { RPCLink } from '@orpc/client/fetch';
import type { ContractRouterClient } from '@orpc/contract';
import { DaemonUnreachableError } from './daemon-unreachable-error.ts';
import { fillPlace } from './fill-place.ts';

interface ClientOptions {
  // The daemon's address, such as `http://127.0.0.1:4917`.
  readonly origin: string;
  readonly cwd: string;
  readonly sessionID: string | undefined;
  readonly fetch: (url: string, init: RequestInit) => Promise<Response>;
}

// The typed client of the daemon's contract. Its interceptor fills the caller's `cwd` and session
// into each input that leaves them out, and a daemon that is down gives a message that says how to
// start it.
export function createClient(options: ClientOptions): ContractRouterClient<typeof contract> {
  const link = new RPCLink({
    origin: options.origin,
    url: '/rpc',
    fetch: async (url, init) => {
      try {
        return await options.fetch(url, init);
      } catch (error) {
        throw new DaemonUnreachableError(options.origin, { cause: error });
      }
    },
  });

  return createORPCClient<ContractRouterClient<typeof contract>>(link, {
    interceptors: [
      (call) =>
        call.next({
          ...call,
          input: fillPlace(call.path, call.input, {
            cwd: options.cwd,
            sessionID: options.sessionID,
          }),
        }),
    ],
  });
}
