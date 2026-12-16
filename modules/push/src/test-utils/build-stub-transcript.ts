import type { Transcript, TranscriptRead } from '../types.ts';

interface ReadCall {
  readonly path: string;
  readonly from: number;
  readonly to: number | undefined;
}

// A transcript that answers from a map of path to read, and says 'missing' for any other path. It
// ignores the offsets and records each call, so a test sees which offsets the module asked for. It
// answers the owner's message after an offset from `owners`, and the one in a range from `inRange`.
export function buildStubTranscript(
  reads: Readonly<Record<string, TranscriptRead>>,
  owners: Readonly<Record<string, string>> = {},
  inRange: Readonly<Record<string, string>> = {},
) {
  const calls: ReadCall[] = [];

  const transcript: Transcript = {
    readAgentText: (path, from, to) => {
      calls.push({ path, from, to });

      return Promise.resolve(reads[path] ?? { kind: 'missing' });
    },
    readOwnerMessage: (path, _from, to) =>
      Promise.resolve((to === undefined ? owners : inRange)[path] ?? null),
  };

  return { transcript, calls };
}
