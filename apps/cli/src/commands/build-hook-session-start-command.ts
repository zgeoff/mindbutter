import type { contract } from '@mindbutter/contract';
import type { ExtraCommand, ExtraCommandContext } from '@zgeoff/orpc-cli';
import { appendHookLogWithin } from '../hooks/append-hook-log-within.ts';
import { runBoundedCall } from '../hooks/run-bounded-call.ts';
import type { AfterOutput, CLIDeps, Timer } from '../types.ts';
import { parseSessionStartHook } from './parse-session-start-hook.ts';

type HookDeps = Pick<CLIDeps, 'appendHookLog' | 'readLocalIndex' | 'readStdin' | 'startTimer'> & {
  readonly afterOutput: AfterOutput;
};

// The hook log gets this long, which keeps the hook inside 500 ms.
const LOG_LIMIT_MS = 50;

// `mindbutter hook session-start`: prints the index as `additionalContext` JSON from a SessionStart
// hook's stdin, then tells the daemon the session started. It always exits 0: when it can't build
// the index, it prints one line that says mindbutter is unavailable and why.
export function buildHookSessionStartCommand(deps: HookDeps): ExtraCommand<typeof contract> {
  return {
    description:
      "Prints the index of the owner's decisions that hold here, for a SessionStart hook. Reads the hook's JSON on stdin, and always exits 0.",
    args: {},
    run: async (context) => {
      const read = await readWithinLimit(deps, context.client);

      const text = read.kind === 'text' ? read.text : `mindbutter is unavailable: ${read.reason}`;

      if (read.kind === 'failed') {
        await appendHookLogWithin(deps, 'session-start', read.reason, LOG_LIMIT_MS);
      }

      return {
        kind: 'ok',
        output: { hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: text } },
        human: text,
      };
    },
  };
}

type Client = ExtraCommandContext<typeof contract>['client'];

type Read =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'failed'; readonly reason: string };

// The hook returns inside 500 ms, so the session starts without waiting on mindbutter.
const HOOK_LIMIT_MS = 450;

// The limit starts before stdin is read, so a caller that holds the pipe open can't hold the hook.
async function readWithinLimit(deps: HookDeps, client: Client): Promise<Read> {
  const limit = deps.startTimer(HOOK_LIMIT_MS);

  const read = await Promise.race([
    readFromStdin(deps, client),
    failWhenElapsed(limit, 'it did not answer within 500 ms.'),
  ]);

  limit.cancel();

  return read;
}

// The index hook's own limit, which the call that follows its output keeps too.
const INDEX_LIMIT_MS = 500;

// Stdin carries the only session ID, so a start whose stdin stalls past the limit goes unrecorded,
// and the session's earlier deliveries still count as `already-pushed` until the next start. The
// index matters more than the count, and a hook that waited would delay the session.
async function readFromStdin(deps: HookDeps, client: Client): Promise<Read> {
  const stdin = await deps.readStdin().catch(() => '');

  const outcome = parseSessionStartHook(stdin);

  if (outcome.kind === 'unreadable') {
    return { kind: 'failed', reason: outcome.message };
  }

  deps.afterOutput(() =>
    runBoundedCall(deps, 'session-start', INDEX_LIMIT_MS, () =>
      client.pushes.sessionStarted({ sessionID: outcome.place.sessionID }),
    ),
  );

  return readFromDaemonOrFile(deps, client, outcome.place);
}

interface HookPlace {
  readonly cwd: string;
  readonly sessionID: string;
}

// The daemon gets the first part of the time, and the database file the rest.
const DAEMON_DEADLINE_MS = 300;

async function readFromDaemonOrFile(
  deps: HookDeps,
  client: Client,
  place: HookPlace,
): Promise<Read> {
  const daemonTimer = deps.startTimer(DAEMON_DEADLINE_MS);

  const daemon = await Promise.race([
    readFromDaemon(client, place),
    failWhenElapsed(daemonTimer, 'the daemon was slow.'),
  ]);

  daemonTimer.cancel();

  if (daemon.kind === 'text') {
    return daemon;
  }

  try {
    const text = await deps.readLocalIndex(place);

    return { kind: 'text', text };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    // The hook prints one line, and a message such as git's can run over several.
    const reason = message.replaceAll(/\s+/gu, ' ').trim();

    return {
      kind: 'failed',
      reason: `the daemon is down and the index did not build: ${reason}`,
    };
  }
}

async function readFromDaemon(client: Client, place: HookPlace): Promise<Read> {
  try {
    const result = await client.decisions.index(place);

    return { kind: 'text', text: result.text };
  } catch {
    return { kind: 'failed', reason: 'the daemon failed.' };
  }
}

async function failWhenElapsed(timer: Timer, reason: string): Promise<Read> {
  await timer.elapsed;

  return { kind: 'failed', reason };
}
