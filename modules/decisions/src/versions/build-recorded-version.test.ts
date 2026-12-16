import { expect, test } from 'bun:test';
import { buildMockRecordInput } from '../test-utils/build-mock-record-input.ts';
import { buildMockWhere } from '../test-utils/build-mock-where.ts';
import { buildRecordedVersion } from './build-recorded-version.ts';

test('it builds version 1 from the input, with where from the place', () => {
  const input = buildMockRecordInput({ holds: 'everywhere' });
  const where = buildMockWhere({ branch: 'feature' });
  const version = buildRecordedVersion('dec_1', input, where, '2026-12-01T09:00:00.000Z');

  expect(version).toStrictEqual({
    decisionID: 'dec_1',
    version: 1,
    change: { kind: 'recorded' },
    title: input.title,
    decision: input.decision,
    why: input.why,
    rejected: input.rejected,
    holds: 'everywhere',
    replaces: [],
    triggers: input.triggers,
    ownerWords: input.ownerWords,
    writer: {
      cwd: input.cwd,
      sessionID: input.sessionID,
      agent: input.agent,
      writtenAt: '2026-12-01T09:00:00.000Z',
    },
    where,
  });
});
