import type { Timer } from './types.ts';

export interface HookExitDeps {
  // A timer that elapses this many ms after the process's start, and then calls `onElapsed`.
  readonly startTimer: (deadlineMs: number, onElapsed: () => void) => Timer;
  readonly hasWrittenStdout: () => boolean;
  readonly writeStdout: (text: string) => void;
  readonly exit: (code: number) => void;
}

// Every hook prints its answer and exits within a second of the process's start, whatever stalls,
// such as a daemon call after the output or a hook log on a slow disk. This leaves the rest of the
// second to Bun's exit. A hook that printed nothing by then prints `{}`.
const HOOK_EXIT_MS = 900;

// Starts the timer that ends a hook at 900 ms, exit code 0. The timer runs the exit itself, so the
// caller gets the timer at once and no promise is left unawaited.
export function startHookExit(deps: HookExitDeps): Timer {
  return deps.startTimer(HOOK_EXIT_MS, () => {
    writeMissingAnswer(deps);

    deps.exit(0);
  });
}

// A failed write, such as to a closed stdout, must not stop the exit that follows.
function writeMissingAnswer(deps: HookExitDeps): void {
  try {
    if (!deps.hasWrittenStdout()) {
      deps.writeStdout('{}\n');
    }
  } catch {}
}
