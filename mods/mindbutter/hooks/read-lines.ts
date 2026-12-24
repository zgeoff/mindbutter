import { READ_CHUNK_BYTES } from './constants.ts';
import type { ModAPI } from './types.ts';

// Reads a file of any size by ranges of bytes, and decodes whole lines only, so no character is cut
// at the edge of a range. Returns the lines that `isKept` takes.
export async function readLines(
  $: Pick<ModAPI, 'fs'>,
  path: string,
  isKept: (line: string) => boolean,
): Promise<string[]> {
  const decoder = new TextDecoder();

  const kept: string[] = [];
  let pending: Uint8Array[] = [];
  let offset = 0;

  const keepFrom = (bytes: Uint8Array): void => {
    for (const line of decoder.decode(bytes).split('\n')) {
      if (isKept(line)) {
        kept.push(line);
      }
    }
  };

  for (;;) {
    const range = await $.fs.read(path, { as: 'bytes', offset, length: READ_CHUNK_BYTES });

    const chunk = Uint8Array.fromBase64(range.base64);

    if (chunk.length === 0) {
      break;
    }

    offset += chunk.length;

    const lastBreak = chunk.lastIndexOf(10);

    if (lastBreak === -1) {
      pending.push(chunk);
    } else {
      keepFrom(joinBytes([...pending, chunk.subarray(0, lastBreak)]));

      pending = [chunk.subarray(lastBreak + 1)];
    }
  }

  const rest = joinBytes(pending);

  if (rest.length > 0) {
    keepFrom(rest);
  }

  return kept;
}

function joinBytes(parts: readonly Uint8Array[]): Uint8Array {
  const joined = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));

  let at = 0;

  for (const part of parts) {
    joined.set(part, at);

    at += part.length;
  }

  return joined;
}
