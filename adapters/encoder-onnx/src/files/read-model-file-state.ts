import { buildSHA256 } from './build-sha256.ts';
import type { ModelFile } from './model-files.ts';

export type ModelFileState = 'ok' | 'missing' | 'wrong-checksum';

// Whether the file is in the folder with the checksum the repo records.
export async function readModelFileState(
  modelDir: string,
  file: ModelFile,
): Promise<ModelFileState> {
  const held = Bun.file(`${modelDir}/${file.path}`);

  const exists = await held.exists();

  if (!exists) {
    return 'missing';
  }

  const bytes = await held.bytes();

  return buildSHA256(bytes) === file.sha256 ? 'ok' : 'wrong-checksum';
}
