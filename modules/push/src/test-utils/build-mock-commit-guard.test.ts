import { expect, test } from 'bun:test';
import { buildMockCommitGuard } from './build-mock-commit-guard.ts';

test('it builds a guard on cursor 0 with no check in flight, with the overrides applied', () => {
  expect(buildMockCommitGuard({ expectedCursor: 40 })).toStrictEqual({
    expectedCursor: 40,
    inFlightSinceMs: Number.MAX_SAFE_INTEGER,
  });
});
