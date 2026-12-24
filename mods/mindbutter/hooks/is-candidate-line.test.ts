import { expect, test } from 'bun:test';
import { isCandidateLine } from './is-candidate-line.ts';

test.each([
  ['{"type":"user","promptSource":"typed"}', true],
  ['{"type":"assistant","message":{"content":[{"type":"text"}]}}', true],
  ['{"type":"assistant","message":{"content":[{"type":"tool_use"}]}}', false],
  ['{"type":"user","isSidechain":true,"promptSource":"typed"}', false],
  ['{"type":"system"}', false],
])('#isCandidateLine takes %s as %p', (line, expected) => {
  expect(isCandidateLine(line)).toBe(expected);
});
