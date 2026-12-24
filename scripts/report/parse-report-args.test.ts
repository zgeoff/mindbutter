import { expect, test } from 'bun:test';
import { parseReportArgs } from './parse-report-args.ts';

test.each([
  [[], { isHuman: false, view: { kind: 'costs' } }],
  [['--human'], { isHuman: true, view: { kind: 'costs' } }],
  [['--session', 's1', '--human'], { isHuman: true, view: { kind: 'session', id: 's1' } }],
  [['--message', 'u1'], { isHuman: false, view: { kind: 'message', id: 'u1' } }],
  [['--session'], null],
  [['--other', 'x'], null],
  [['--message', 'u1', 'u2'], null],
] as const)('#parseReportArgs reads %p', (args, expected) => {
  expect(parseReportArgs(args)).toStrictEqual(expected);
});
