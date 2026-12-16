import { expect } from 'bun:test';
import type { Transcript } from '../types.ts';

export interface AppendedRange {
  readonly from: number;
  readonly to: number;
}

// A transcript file of the adapter's own format that the test can add to, and the port on it. Each
// append adds one whole line and returns the byte range it took.
export interface TranscriptHarness {
  readonly transcript: Transcript;
  readonly path: string;
  readonly appendAgentText: (text: string) => Promise<AppendedRange>;
  readonly appendOwnerMessage: (text: string) => Promise<AppendedRange>;
  readonly removeFile: () => Promise<void>;
}

type ContractCase = readonly [title: string, check: (harness: TranscriptHarness) => Promise<void>];

// The checks that every Transcript adapter passes, the in-memory fake and transcript-file alike.
// Each case starts with no file at the harness's path.
export function resolveTranscriptContract(): ContractCase[] {
  return [
    [
      'reads the agent text from the offset to the end of the last line',
      async (harness) => {
        await harness.appendAgentText('first');

        const second = await harness.appendAgentText('second');
        const read = await harness.transcript.readAgentText(harness.path, second.from);

        expect(read).toStrictEqual({
          kind: 'read',
          texts: ['second'],
          from: second.from,
          to: second.to,
          size: second.to,
        });
      },
    ],
    [
      'leaves the owner message out of the agent text',
      async (harness) => {
        await harness.appendOwnerMessage('add a changelog entry');

        const reply = await harness.appendAgentText('I will add it');
        const read = await harness.transcript.readAgentText(harness.path, 0);

        expect(read).toStrictEqual({
          kind: 'read',
          texts: ['I will add it'],
          from: 0,
          to: reply.to,
          size: reply.to,
        });
      },
    ],
    [
      'reads only the range it is given',
      async (harness) => {
        const first = await harness.appendAgentText('first');
        const second = await harness.appendAgentText('second');
        const read = await harness.transcript.readAgentText(harness.path, first.from, first.to);

        expect(read).toStrictEqual({
          kind: 'read',
          texts: ['first'],
          from: 0,
          to: first.to,
          size: second.to,
        });
      },
    ],
    [
      'reads the last 64 KiB of a longer stretch, from a line start, to the end',
      async (harness) => {
        await harness.appendAgentText('x'.repeat(70 * 1024));

        const last = await harness.appendAgentText('the last line');
        const read = await harness.transcript.readAgentText(harness.path, 0);

        expect(read).toStrictEqual({
          kind: 'read',
          texts: ['the last line'],
          from: last.from,
          to: last.to,
          size: last.to,
        });
      },
    ],
    [
      'reads from the start when the offset is past the end of the file',
      async (harness) => {
        const line = await harness.appendAgentText('only');
        const read = await harness.transcript.readAgentText(harness.path, line.to + 500);

        expect(read).toStrictEqual({
          kind: 'read',
          texts: ['only'],
          from: 0,
          to: line.to,
          size: line.to,
        });
      },
    ],
    [
      'says missing for a file that is gone, and for a range past its end',
      async (harness) => {
        const line = await harness.appendAgentText('only');
        const pastEnd = await harness.transcript.readAgentText(harness.path, 0, line.to + 1);

        await harness.removeFile();

        const gone = await harness.transcript.readAgentText(harness.path, 0);

        expect([pastEnd, gone]).toStrictEqual([{ kind: 'missing' }, { kind: 'missing' }]);
      },
    ],
    [
      'gives the first owner message that starts at or after the offset',
      async (harness) => {
        await harness.appendOwnerMessage('paint the blue door');

        const reply = await harness.appendAgentText('done');

        await harness.appendOwnerMessage('lock the blue door');
        await harness.appendOwnerMessage('open the window');

        const message = await harness.transcript.readOwnerMessage(harness.path, reply.from);

        expect(message).toBe('lock the blue door');
      },
    ],
    [
      'gives null when no owner message follows the offset, or the file is gone',
      async (harness) => {
        await harness.appendOwnerMessage('paint the blue door');

        const reply = await harness.appendAgentText('done');
        const none = await harness.transcript.readOwnerMessage(harness.path, reply.from);

        await harness.removeFile();

        const gone = await harness.transcript.readOwnerMessage(harness.path, 0);

        expect([none, gone]).toStrictEqual([null, null]);
      },
    ],
  ];
}
