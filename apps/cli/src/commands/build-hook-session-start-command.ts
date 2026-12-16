import type { contract } from '@mindbutter/contract';
import type { ExtraCommand, ExtraCommandContext } from '@zgeoff/orpc-cli';
import type { CLIDeps, Timer } from '../types.ts';
import { parseSessionStartHook } from './parse-session-start-hook.ts';

type HookDeps = Pick<CLIDeps, 'readLocalIndex' | 'startTimer'>;

// `mindbutter hook session-start`: reads a SessionStart hook's JSON on stdin and prints the index as
// `additionalContext` JSON, which Claude Code and Codex both add to the context. It always exits 0:
// when it can't build the index, it prints one line that says mindbutter is unavailable and why.
export function buildHookSessionStartCommand(
  deps: HookDeps & Pick<CLIDeps, 'readStdin'>,
): ExtraCommand<typeof contract> {
  return {
    description:
      "Prints the index of the owner's decisions that hold here, for a SessionStart hook. Reads the hook's JSON on stdin, and always exits 0.",
    args: {},
    run: async (context) => {
      const stdin = await deps.readStdin();
      const read = await readWithinLimit(deps, context.client, stdin);

      const text = read.kind === 'text' ? read.text : `mindbutter is unavailable: ${read.reason}`;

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

async function readWithinLimit(deps: HookDeps, client: Client, stdin: string): Promise<Read> {
  const outcome = parseSessionStartHook(stdin);

  if (outcome.kind === 'unreadable') {
    return { kind: 'failed', reason: outcome.message };
  }

  const limit = deps.startTimer(HOOK_LIMIT_MS);

  const read = await Promise.race([
    readFromDaemonOrFile(deps, client, outcome.place),
    failWhenElapsed(limit, 'it did not answer within 500 ms.'),
  ]);

  limit.cancel();

  return read;
}

interface HookPlace {
  readonly cwd: string;
  readonly sessionID: string;
}

// The daemon gets the first part of the time, and the database file the rest.
const DAEMON_LIMIT_MS = 250;

async function readFromDaemonOrFile(
  deps: HookDeps,
  client: Client,
  place: HookPlace,
): Promise<Read> {
  const daemonTimer = deps.startTimer(DAEMON_LIMIT_MS);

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
    const reason = error instanceof Error ? error.message : String(error);

    return {
      kind: 'failed',
      reason: `the daemon is down and the database file did not read: ${reason}`,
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
