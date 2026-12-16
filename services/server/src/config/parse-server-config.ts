import { join } from 'node:path';
import { z } from 'zod';
import type { ConfigResult } from '../types.ts';

const DEFAULT_PORT = 4917;

const envSchema = z.object({
  MINDBUTTER_PORT: z.coerce.number().int().min(1).max(65_535).default(DEFAULT_PORT),
  MINDBUTTER_DB: z.string().min(1).optional(),
  XDG_DATA_HOME: z.string().min(1).optional(),
  HOME: z.string().min(1).optional(),
});

// Reads the daemon's config from the environment: `$MINDBUTTER_PORT` (default 4917), and the
// database at `$MINDBUTTER_DB`, or `mindbutter/mindbutter.db` under `$XDG_DATA_HOME` (default
// `~/.local/share`).
export function parseServerConfig(env: Readonly<Record<string, string | undefined>>): ConfigResult {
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

  return { kind: 'config', config: { port: parsed.data.MINDBUTTER_PORT, dbPath } };
}
