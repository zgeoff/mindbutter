import { mkdir, rename } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { buildSHA256 } from './build-sha256.ts';
import { ChecksumMismatchError } from './checksum-mismatch-error.ts';
import { DownloadFailedError } from './download-failed-error.ts';
import { MODEL_FILES } from './model-files.ts';
import type { ModelFile } from './model-files.ts';
import { readModelFileState } from './read-model-file-state.ts';

// Downloads each file that the folder lacks, or holds with another checksum, and refuses a download
// whose SHA-256 differs from the pinned one. A file that is in place is not downloaded again.
// Returns the path of each file.
export async function writeModelFiles(
  modelDir: string,
  files: readonly ModelFile[] = MODEL_FILES,
): Promise<string[]> {
  const written: string[] = [];

  for (const file of files) {
    const target = join(modelDir, file.path);

    const state = await readModelFileState(modelDir, file);

    if (state !== 'ok') {
      const bytes = await readCheckedFile(file);

      await writeWholeFile(target, bytes);
    }

    written.push(target);
  }

  return written;
}

async function readCheckedFile(file: ModelFile): Promise<Uint8Array> {
  const response = await fetch(file.url);

  if (!response.ok) {
    throw new DownloadFailedError(file.url, response.status);
  }

  const bytes = await response.bytes();

  const actual = buildSHA256(bytes);

  if (actual !== file.sha256) {
    throw new ChecksumMismatchError(file.path, file.sha256, actual);
  }

  return bytes;
}

// A rename puts the whole file in place at once, so a stopped download leaves no partial file under
// the pinned name.
async function writeWholeFile(target: string, bytes: Uint8Array): Promise<void> {
  await mkdir(dirname(target), { recursive: true });

  await Bun.write(`${target}.part`, bytes);

  await rename(`${target}.part`, target);
}
