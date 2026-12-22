import { isAbsolute, join } from 'node:path';

// An empty variable counts as unset, as the XDG base directory spec says.
export function resolveHookLogPath(
  env: Readonly<Record<string, string | undefined>>,
): string | null {
  const xdg = env['XDG_STATE_HOME'] ?? '';
  const stateHome = xdg === '' ? join(env['HOME'] ?? '', '.local', 'state') : xdg;

  return isAbsolute(stateHome) ? join(stateHome, 'mindbutter', 'hook.log') : null;
}
