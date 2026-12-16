import { z } from 'zod';

const DEFAULT_PORT = 4917;
const portSchema = z.coerce.number().int().min(1).max(65_535).default(DEFAULT_PORT);

export type PortResult =
  | { readonly kind: 'port'; readonly port: number }
  | { readonly kind: 'refused'; readonly message: string };

// Reads the daemon's port from `$MINDBUTTER_PORT`, which is 4917 when unset. The daemon listens on
// it and the CLI calls it.
export function parseDaemonPort(env: Readonly<Record<string, string | undefined>>): PortResult {
  const parsed = portSchema.safeParse(env['MINDBUTTER_PORT']);

  if (!parsed.success) {
    return {
      kind: 'refused',
      message: 'Set MINDBUTTER_PORT to a whole number from 1 to 65535.',
    };
  }

  return { kind: 'port', port: parsed.data };
}
