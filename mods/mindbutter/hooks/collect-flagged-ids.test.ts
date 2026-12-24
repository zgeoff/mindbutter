import { expect, test } from 'bun:test';
import { collectFlaggedIDs } from './collect-flagged-ids.ts';

test.each([
  ['nothing', [], []],
  ['one message', [{ StartLine: 2, EndLine: 2 }], ['u1']],
  ['a line off the end of a message', [{ StartLine: 4, EndLine: 4 }], ['u1']],
  ['two messages', [{ StartLine: 3, EndLine: 6 }], ['u1', 'u2']],
  ['no message', [{ StartLine: 40, EndLine: 40 }], null],
  ['a finding with no lines', [{ RuleID: 'x' }], null],
  ['a report that is no list', { findings: [] }, null],
])('it flags %s', (_name, report, flagged) => {
  const batch = {
    text: '',
    messages: [
      { id: 'u1', firstLine: 1, lastLine: 3 },
      { id: 'u2', firstLine: 6, lastLine: 8 },
    ],
  };

  expect(collectFlaggedIDs(batch, report)).toStrictEqual(flagged);
});
