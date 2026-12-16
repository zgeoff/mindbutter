import { randomUUID } from 'node:crypto';
import { mkdir, rename, rm } from 'node:fs/promises';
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
      await writeCheckedFile(file, target);
    }

    written.push(target);
  }

  return written;
}

// Each download goes to its own temporary file, and its checksum is read from that file, so two
// downloads at once can't publish each other's partial bytes. A rename then puts the whole file in
// place at once.
async function writeCheckedFile(file: ModelFile, target: string): Promise<void> {
  const response = await fetch(file.url);

  if (!response.ok) {
    throw new DownloadFailedError(file.url, response.status);
  }

  await mkdir(dirname(target), { recursive: true });

  const temporary = `${target}.${String(process.pid)}-${randomUUID()}.part`;

  try {
    await Bun.write(temporary, response);

    const bytes = await Bun.file(temporary).bytes();

    const actual = buildSHA256(bytes);

    if (actual !== file.sha256) {
      throw new ChecksumMismatchError(file.path, file.sha256, actual);
    }

    await rename(temporary, target);
  } finally {
    await rm(temporary, { force: true });
  }
}
