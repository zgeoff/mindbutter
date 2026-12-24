// The folder that holds one folder per session. An empty variable counts as unset.
export function resolveStateDir(
  xdgStateHome: string | undefined,
  home: string | undefined,
): string | null {
  if (xdgStateHome !== undefined && xdgStateHome !== '') {
    return `${xdgStateHome}/mindbutter/sessions`;
  }

  if (home === undefined || home === '') {
    return null;
  }

  return `${home}/.local/state/mindbutter/sessions`;
}
