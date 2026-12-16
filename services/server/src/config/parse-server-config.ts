import { isAbsolute, join } from 'node:path';
import { parseDaemonPort } from '@mindbutter/contract';
import { resolveModelDir } from '@mindbutter/encoder-onnx';
import { z } from 'zod';
import type { ConfigResult } from '../types.ts';

const envSchema = z.object({
  MINDBUTTER_DB: z.string().min(1).optional(),
  XDG_DATA_HOME: z.string().min(1).optional(),
  HOME: z.string().min(1).optional(),
});

// Reads the daemon's config from the environment: `$MINDBUTTER_PORT` (default 4917), and the
// database at `$MINDBUTTER_DB`, or `mindbutter/mindbutter.db` under `$XDG_DATA_HOME` (default
// `~/.local/share`), and the model at `$MINDBUTTER_MODEL_DIR`, or under the same data folder.
export function parseServerConfig(env: Readonly<Record<string, string | undefined>>): ConfigResult {
  const port = parseDaemonPort(env);

  if (port.kind === 'refused') {
    return port;
  }

  const parsed = envSchema.safeParse(env);

  if (!parsed.success) {
    const [issue] = parsed.error.issues;

    return {
      kind: 'refused',
      message: `Fix ${issue?.path.join('.') ?? 'the environment'}: ${issue?.message ?? 'it is invalid'}.`,
    };
  }

  const dataHome =
    parsed.data.XDG_DATA_HOME ??
    (parsed.data.HOME === undefined ? undefined : join(parsed.data.HOME, '.local', 'share'));

  const dbPath =
    parsed.data.MINDBUTTER_DB ??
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
