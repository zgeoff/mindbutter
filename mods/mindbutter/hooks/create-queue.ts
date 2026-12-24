export type Serialize = <T>(task: () => Promise<T>) => Promise<T>;

// Runs one task at a time, so two compactions of a session, such as a precompute and the
// compaction beside it, never rewrite a file over each other.
export function createQueue(): Serialize {
  let last: Promise<unknown> = Promise.resolve();

  return <T>(task: () => Promise<T>): Promise<T> => {
    const previous = last;

    const run = (async () => {
      await previous;

      return task();
    })();

    // a task that fails must not stop the next one; its own caller still sees the failure
    last = Promise.allSettled([run]);

    return run;
  };
}
