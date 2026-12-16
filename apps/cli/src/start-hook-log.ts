import { appendFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { resolveHookLogPath } from './hooks/resolve-hook-log-path.ts';

// The writer of the hook log: it appends one line, `<time> <hook> <reason>`, to
// `$XDG_STATE_HOME/mindbutter/hook.log`. It does nothing when the environment names no log, and it
// never throws, because a hook exits 0 whatever happens.
export function startHookLog(
  env: Readonly<Record<string, string | undefined>>,
): (hook: string, reason: string) => Promise<void> {
  const path = resolveHookLogPath(env);

  return async (hook, reason) => {
    if (path === null) {
      return;
    }

    const oneLine = reason.replaceAll(/\s+/gu, ' ').trim();

    try {
      await mkdir(dirname(path), { recursive: true });
      await appendFile(path, `${new Date().toISOString()} ${hook} ${oneLine}\n`);
    } catch {
      // The log is the last place to report a failure.
    }
  };
}
