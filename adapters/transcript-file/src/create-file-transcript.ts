import { open, stat } from 'node:fs/promises';
import type { Transcript, TranscriptRead } from '@mindbutter/push';
import { collectAgentTexts } from './collect-agent-texts.ts';
import { collectLines } from './collect-lines.ts';
import type { CollectedLines } from './collect-lines.ts';
import { findOwnerText } from './find-owner-text.ts';
import { pickWindow } from './pick-window.ts';

// A check reads at most this many bytes of a transcript.
const READ_LIMIT_BYTES = 64 * 1024;

// Only `pushes list` reads the owner's message, never a hook, and Codex can inject more than 64 KiB
// of instructions before the prompt.
const OWNER_READ_LIMIT_BYTES = 1024 * 1024;

// The Transcript port on a Claude Code or Codex transcript file, a JSON line for each record. It
// reads from a byte offset to the last complete line, and a stretch longer than 64 KiB reads its last
// 64 KiB.
export function createFileTranscript(): Transcript {
  return {
    readAgentText: async (path, from, to) => {
      const collected = await readLines(path, {
        from,
        to,
        isFixed: to !== undefined,
        limitBytes: READ_LIMIT_BYTES,
      });

      if (collected === null) {
        return { kind: 'missing' } satisfies TranscriptRead;
      }

      return {
        kind: 'read',
        texts: collected.lines.flatMap((line) => collectAgentTexts(parseLine(line))),
        from: collected.from,
        to: collected.to,
        size: collected.size,
      } satisfies TranscriptRead;
    },
    readOwnerMessage: async (path, from) => {
      const collected = await readLines(path, {
        from,
        to: from + OWNER_READ_LIMIT_BYTES,
        isFixed: false,
        limitBytes: OWNER_READ_LIMIT_BYTES,
      });

      for (const line of collected?.lines ?? []) {
        const text = findOwnerText(parseLine(line));

        if (text !== null) {
          return text;
        }
      }

      return null;
    },
  };
}

interface LinesRead {
  readonly from: number;
  readonly to: number | undefined;
  readonly isFixed: boolean;
  readonly limitBytes: number;
}

// The lines of the planned read, or null when the file is gone. A fixed range that ends past the
// file is a range of an earlier file, replaced since, so it reads nothing.
async function readLines(
  path: string,
  read: LinesRead,
): Promise<(CollectedLines & { readonly size: number }) | null> {
  const size = await readFileSize(path);

  if (size === null || (read.isFixed && read.to !== undefined && read.to > size)) {
    return null;
  }

  const plan = pickWindow(size, { from: read.from, to: read.to }, read.limitBytes);

  const bytes = await readBytes(path, plan.readFrom, plan.end);

  return bytes === null ? null : { ...collectLines(bytes, plan), size };
}

async function readFileSize(path: string): Promise<number | null> {
  try {
    const info = await stat(path);

    return info.size;
  } catch {
    return null;
  }
}

async function readBytes(path: string, from: number, end: number): Promise<Uint8Array | null> {
  try {
    const handle = await open(path, 'r');

    try {
      const buffer = new Uint8Array(Math.max(0, end - from));

      const result = await handle.read(buffer, 0, buffer.length, from);

      return buffer.subarray(0, result.bytesRead);
    } finally {
      await handle.close();
    }
  } catch {
    return null;
  }
}

function parseLine(line: string): unknown {
  try {
    const parsed: unknown = JSON.parse(line);

    return parsed;
  } catch {
    return undefined;
  }
}
