// The host, in lower case, and the full path of a git remote URL, with any user, port and trailing
// `.git` taken off: `git@github.com:acme/kite.git` and `https://github.com/acme/kite` both give
// `github.com/acme/kite`. Null when the text is no remote URL.
export function parseRemoteURL(remoteURL: string): string | null {
  const text = remoteURL.trim();
  const scheme = /^[a-z][a-z0-9+.-]*:\/\/(?<authority>[^/]+)\/(?<path>[^?#]+)/iu.exec(text);
  const scp = /^(?:[^@/\s]+@)?(?<authority>[^/:\s]+):(?<path>(?!\/\/).+)$/u.exec(text);
  const parts = scheme?.groups ?? scp?.groups;

  if (parts?.['authority'] === undefined || parts['path'] === undefined) {
    return null;
  }

  const host = parts['authority'].replace(/^.*@/u, '').replace(/:\d*$/u, '').toLowerCase();

  const path = parts['path']
    .replace(/\/+$/u, '')
    .replace(/\.git$/u, '')
    .replace(/^\/+/u, '');

  return host === '' || path === '' ? null : `${host}/${path}`;
}
