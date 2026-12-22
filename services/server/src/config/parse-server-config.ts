import { isAbsolute, join } from 'node:path';
import { parseDaemonPort } from '@mindbutter/contract';
import { resolveModelDir } from '@mindbutter/encoder-onnx';
import type { ConfigResult } from '../types.ts';

// Reads the daemon's config from the environment: `$MINDBUTTER_PORT` (default 4917), and the
// database at `$MINDBUTTER_DB`, or `mindbutter/mindbutter.db` under `$XDG_DATA_HOME` (default
// `~/.local/share`), and the model at `$MINDBUTTER_MODEL_DIR`, or under the same data folder.
export function parseServerConfig(env: Readonly<Record<string, string | undefined>>): ConfigResult {
  const port = parseDaemonPort(env);

  if (port.kind === 'refused') {
    return port;
  }

  // The XDG spec covers only the XDG variables, and a database path that falls back quietly
  // would put the owner's decisions in another store.
  if (env['MINDBUTTER_DB'] === '') {
    return {
      kind: 'refused',
      message: 'Set MINDBUTTER_DB to the absolute path of the database, or unset it.',
    };
  }

  const home = findSetVariable(env, 'HOME');

  const dataHome =
    findSetVariable(env, 'XDG_DATA_HOME') ??
    (home === undefined ? undefined : join(home, '.local', 'share'));

  const dbPath =
    env['MINDBUTTER_DB'] ??
    (dataHome === undefined ? undefined : join(dataHome, 'mindbutter', 'mindbutter.db'));

  if (dbPath === undefined) {
    return {
      kind: 'refused',
      message:
        'Set MINDBUTTER_DB to the path of the database, because HOME and XDG_DATA_HOME are not set.',
    };
  }

  // The daemon and the hooks run in different folders, so a relative path names two files.
  if (!isAbsolute(dbPath)) {
    return {
      kind: 'refused',
      message:
        'Set MINDBUTTER_DB, XDG_DATA_HOME and HOME to absolute paths, because the daemon and the hooks run in different folders.',
    };
  }

  return { kind: 'config', config: { port: port.port, dbPath, modelDir: resolveModelDir(env) } };
}

// An empty variable counts as unset, as the XDG base directory spec says.
function findSetVariable(
  env: Readonly<Record<string, string | undefined>>,
  name: string,
): string | undefined {
  const value = env[name];

  return value === '' ? undefined : value;
}
