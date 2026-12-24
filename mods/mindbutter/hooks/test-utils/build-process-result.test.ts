import { expect, test } from 'bun:test';
import { buildProcessResult } from './build-process-result.ts';

test('it builds the result of a program whose output came whole', () => {
  expect(buildProcessResult(1, 'out')).toStrictEqual({
    exitCode: 1,
    stdout: 'out',
    stderr: '',
    isStdoutTruncated: false,
    isStderrTruncated: false,
  });
});
