import { isAbsolute, join } from 'node:path';

// `mindbutter/hook.log` under `$XDG_STATE_HOME` (default `~/.local/state`), or null when neither it
// nor HOME is an absolute path.
export function resolveHookLogPath(
  env: Readonly<Record<string, string | undefined>>,
): string | null {
  const stateHome =
    env['XDG_STATE_HOME'] ??
    (env['HOME'] === undefined ? undefined : join(env['HOME'], '.local', 'state'));

  if (stateHome === undefined || !isAbsolute(stateHome)) {
    return null;
  }

  return join(stateHome, 'mindbutter', 'hook.log');
}
