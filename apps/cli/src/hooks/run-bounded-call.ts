import { LOG_LIMIT_MS, appendHookLogWithin } from './append-hook-log-within.ts';
import type { HookDeps } from './types.ts';

// Runs a call that follows a hook's output, such as telling the daemon what the hook printed. It
// waits for the call until the hook's time limit, counted in ms from the start of the process, and
// appends one line to the hook log when the call fails or is still running then.
export async function runBoundedCall(
  deps: HookDeps,
  hook: string,
  deadlineMs: number,
  call: () => Promise<unknown>,
): Promise<void> {
  const limit = deps.startTimer(deadlineMs);

  const failure = await Promise.race([
    call().then(
      () => null,
      (error: unknown) => (error instanceof Error ? error.message : String(error)),
    ),
    limit.elapsed.then(() => 'the daemon did not answer in time.'),
  ]);

  limit.cancel();

  if (failure !== null) {
    await appendHookLogWithin(deps, hook, failure, LOG_LIMIT_MS);
  }
}
