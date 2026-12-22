import { isAbsolute, join } from 'node:path';

// `mindbutter/hook.log` under `$XDG_STATE_HOME` (default `~/.local/state`), or null when the
// folder is not an absolute path. An empty variable counts as unset, as the XDG base directory spec says.
export function resolveHookLogPath(
  env: Readonly<Record<string, string | undefined>>,
): string | null {
  const xdg = env['XDG_STATE_HOME'] ?? '';
  const stateHome = xdg === '' ? join(env['HOME'] ?? '', '.local', 'state') : xdg;

  return isAbsolute(stateHome) ? join(stateHome, 'mindbutter', 'hook.log') : null;
}
