import { expect, test } from 'bun:test';
import { buildFailure } from './build-failure.ts';

test.each([
  [Object.assign(new Error('secret text'), { code: 'ENOENT' }), 'ENOENT'],
  [new SyntaxError('Unexpected token in "secret text"'), 'SyntaxError'],
  ['secret text', 'unknown'],
])('#buildFailure names the error and never quotes it', (thrown, reason) => {
  expect(buildFailure('transcript', thrown)).toStrictEqual({ step: 'transcript', reason });
});
