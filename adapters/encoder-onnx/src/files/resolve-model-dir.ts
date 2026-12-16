import { join } from 'node:path';

// The folder of the model files: `$MINDBUTTER_MODEL_DIR`, or `mindbutter/models/mdbr-leaf-ir`
// under `$XDG_DATA_HOME` (default `~/.local/share`), beside the database. Null when the
// environment names no folder.
export function resolveModelDir(env: Readonly<Record<string, string | undefined>>): string | null {
  const explicit = env['MINDBUTTER_MODEL_DIR'];

  if (explicit !== undefined && explicit !== '') {
    return explicit;
  }

  const xdg = env['XDG_DATA_HOME'];

  if (xdg !== undefined && xdg !== '') {
    return join(xdg, 'mindbutter', 'models', 'mdbr-leaf-ir');
  }

  const home = env['HOME'];

  return home === undefined || home === ''
    ? null
    : join(home, '.local', 'share', 'mindbutter', 'models', 'mdbr-leaf-ir');
}
