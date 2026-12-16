import { join } from 'node:path';
import { MODEL_FILES } from '../files/model-files.ts';
import { resolveModelDir } from '../files/resolve-model-dir.ts';

// Whether every model file is in the model folder that the environment names. A test that loads
// the real model, 23 MB, runs only when it is, and CI skips it.
export async function probeModelPresent(
  env: Readonly<Record<string, string | undefined>>,
): Promise<boolean> {
  const modelDir = resolveModelDir(env);

  if (modelDir === null) {
    return false;
  }

  const held = await Promise.all(
    MODEL_FILES.map((file) => Bun.file(join(modelDir, file.path)).exists()),
  );

  return held.every(Boolean);
}
