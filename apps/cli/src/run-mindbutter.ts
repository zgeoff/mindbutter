import { parseDaemonPort } from '@mindbutter/contract';
import { runContractCLI } from '@zgeoff/orpc-cli';
import type { ExitCode } from '@zgeoff/orpc-cli';
import { buildCLIConfig } from './build-cli-config.ts';
import { createClient } from './client/create-client.ts';
import type { CLIDeps } from './types.ts';

const VERSION = '0.0.1';

// Port 0 accepts no connection.
const UNREACHABLE_PORT = 0;

// Runs one `mindbutter` command line against the daemon, writes its result through `deps.io`, and
// returns the exit code.
export async function runMindbutter(deps: CLIDeps): Promise<ExitCode> {
  const port = parseDaemonPort(deps.env);
  const isSessionStartHook = deps.argv[0] === 'hook' && deps.argv[1] === 'session-start';

  // The session-start hook exits 0 whatever the environment holds, so a bad port gives it a daemon
  // that no call reaches, and it builds the index from the database file.
  if (port.kind === 'refused' && !isSessionStartHook) {
    const error = { error: { kind: 'usage', message: port.message } };

    deps.io.writeStderr(`${JSON.stringify(error)}\n`);

    return 2;
  }

  const client = createClient({
    origin: `http://127.0.0.1:${port.kind === 'port' ? port.port : UNREACHABLE_PORT}`,
    cwd: deps.cwd,
    sessionID: deps.env['CLAUDE_CODE_SESSION_ID'],
    fetch: deps.fetch,
  });

  const exitCode = await runContractCLI({
    ...buildCLIConfig(deps),
    version: VERSION,
    argv: deps.argv,
    client,
    io: deps.io,
  });

  return exitCode;
}
