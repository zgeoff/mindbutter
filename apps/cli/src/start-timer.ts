import type { Timer } from './types.ts';

// Starts a timer whose `cancel` clears it, so a timer that is no longer needed never holds the
// process open. `onElapsed` runs when the delay is up, for a caller that has nothing to await.
export function startTimer(delayMs: number, onElapsed: () => void = () => {}): Timer {
  const timer = Promise.withResolvers<void>();

  const handle = setTimeout(() => {
    timer.resolve();

    onElapsed();
  }, delayMs);

  return {
    elapsed: timer.promise,
    cancel: () => {
      clearTimeout(handle);
    },
  };
}
