import type { Timer } from './types.ts';

export interface HookExitDeps {
  // A timer that elapses this many ms after the process's start.
  readonly startTimer: (deadlineMs: number) => Timer;
  readonly hasWrittenStdout: () => boolean;
  readonly writeStdout: (text: string) => void;
  readonly exit: (code: number) => void;
}

// Every hook prints its answer and exits within a second of the process's start, whatever stalls,
// such as a daemon call after the output or a hook log on a slow disk. This leaves the rest of the
// second to Bun's exit. A hook that printed nothing by then prints `{}`.
const HOOK_EXIT_MS = 900;

// Starts the timer that ends a hook at 900 ms, exit code 0.
export function startHookExit(deps: HookExitDeps): Timer {
  const timer = deps.startTimer(HOOK_EXIT_MS);

  // The caller needs the timer at once, so this function can't await the exit.
  // oxlint-disable-next-line promise/prefer-await-to-then
  exitWhenElapsed(deps, timer).catch(() => {
    deps.exit(0);
  });

  return timer;
}

async function exitWhenElapsed(deps: HookExitDeps, timer: Timer): Promise<void> {
  await timer.elapsed;

  if (!deps.hasWrittenStdout()) {
    deps.writeStdout('{}\n');
  }

  deps.exit(0);
}
