import { startTimer } from '../start-timer.ts';
import type { HookDeps } from './types.ts';

// The hook log gets this long after the hook's own limit, which leaves the rest of the second to the
// process's exit.
export const LOG_LIMIT_MS = 150;

// Appends one line to the hook log, and gives up on the line when the file does not answer in time:
// a slow disk must not hold a hook past its second. A failed append is dropped too, as the log is
// all a hook has to say that it gave up.
export async function appendHookLogWithin(
  deps: Pick<HookDeps, 'appendHookLog'>,
  hook: string,
  reason: string,
  limitMs: number,
): Promise<void> {
  const limit = startTimer(limitMs);

  await Promise.race([deps.appendHookLog(hook, reason).catch(() => {}), limit.elapsed]);

  limit.cancel();
}
