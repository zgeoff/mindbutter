import type { Transcript, TranscriptRead } from '../types.ts';
import type { AppendedRange } from './resolve-transcript-contract.ts';

// A message as the fake keeps it: who wrote it, its text, and its byte range in the file.
interface FakeLine {
  readonly kind: 'agent' | 'owner';
  readonly text: string;
  readonly from: number;
  readonly to: number;
}

// A read reads at most this many bytes, as the real adapter does.
const READ_LIMIT_BYTES = 64 * 1024;

// The bytes of a line beyond its text, such as the JSON around it and its line break.
const LINE_OVERHEAD_BYTES = 64;

// The in-memory second adapter of Transcript. Each file is a list of whole lines, and each line takes
// as many bytes as its text in UTF-8 plus a fixed record overhead, so offsets behave as in a real
// file: a read starts at the first line at or after its offset, and reads at most 64 KiB.
export function buildFakeTranscript() {
  const files = new Map<string, FakeLine[]>();

  const append = (path: string, kind: FakeLine['kind'], text: string): AppendedRange => {
    const lines = files.get(path) ?? [];
    const from = lines.at(-1)?.to ?? 0;
    const to = from + LINE_OVERHEAD_BYTES + new TextEncoder().encode(text).length;

    files.set(path, [...lines, { kind, text, from, to }]);

    return { from, to };
  };

  const transcript: Transcript = {
    readAgentText: (path, from, to) => {
      const lines = files.get(path);

      if (lines === undefined) {
        return Promise.resolve({ kind: 'missing' } satisfies TranscriptRead);
      }

      const size = lines.at(-1)?.to ?? 0;

      if (to !== undefined && to > size) {
        return Promise.resolve({ kind: 'missing' } satisfies TranscriptRead);
      }

      const end = to ?? size;
      const start = from > end ? 0 : from;
      const windowStart = end - start > READ_LIMIT_BYTES ? end - READ_LIMIT_BYTES : start;
      const read = lines.filter((line) => line.from >= windowStart && line.to <= end);

      return Promise.resolve({
        kind: 'read',
        texts: read.filter((line) => line.kind === 'agent').map((line) => line.text),
        from: read[0]?.from ?? end,
        to: read.at(-1)?.to ?? end,
      } satisfies TranscriptRead);
    },
    readOwnerMessage: (path, from, to) => {
      const owners = (files.get(path) ?? []).filter((line) => line.kind === 'owner');

      if (to !== undefined) {
        const inRange = owners.filter((line) => line.from >= from && line.from < to);

        return Promise.resolve(inRange.at(-1)?.text ?? null);
      }

      const after = owners.find((line) => line.from >= from && line.from < from + READ_LIMIT_BYTES);

      return Promise.resolve(after?.text ?? null);
    },
  };

  return {
    transcript,
    appendAgentText: (path: string, text: string) => append(path, 'agent', text),
    appendOwnerMessage: (path: string, text: string) => append(path, 'owner', text),
    removeFile: (path: string) => {
      files.delete(path);
    },
  };
}
