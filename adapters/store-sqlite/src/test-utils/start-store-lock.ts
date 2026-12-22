import { fileURLToPath } from 'node:url';
import { start } from '@zgeoff/testing/process';

const program = fileURLToPath(new URL('hold-store-lock.ts', import.meta.url));

// Locks the database file at `path` from another process until the test ends, or until the time
// `releaseAfter` sets. Another process holds it because bun:sqlite blocks the thread that waits for
// a lock, so the test's own process couldn't let go of it during the wait.
export async function startStoreLock(path: string) {
  const holder = await start([process.execPath, program, path], { ready: { stdout: 'locked' } });

  return { releaseAfter: (delayMs: number) => holder.write(`${delayMs}\n`) };
}
