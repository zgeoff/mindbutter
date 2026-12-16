import type { Timer } from './types.ts';

// Starts a timer whose `cancel` clears it, so a timer that is no longer needed never holds the
// process open.
export function startTimer(delayMs: number): Timer {
  const timer = Promise.withResolvers<void>();
  const handle = setTimeout(timer.resolve, delayMs);

  return {
    elapsed: timer.promise,
    cancel: () => {
      clearTimeout(handle);
    },
  };
}
