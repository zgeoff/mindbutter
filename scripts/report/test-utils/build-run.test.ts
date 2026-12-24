import { expect, test } from 'bun:test';
import { buildRun } from './build-run.ts';

test('it builds a finished run with what a test overrides', () => {
  expect(buildRun({ runID: 'run-9' })).toMatchObject({ runID: 'run-9', result: { typed: 0 } });
});
