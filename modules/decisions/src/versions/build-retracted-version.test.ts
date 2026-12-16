import { expect, test } from 'bun:test';
import { buildMockRetractInput } from '../test-utils/build-mock-retract-input.ts';
import { buildMockStoredVersion } from '../test-utils/build-mock-stored-version.ts';
import { buildRetractedVersion } from './build-retracted-version.ts';

test('it copies the latest version unchanged and marks it retracted', () => {
  const latest = buildMockStoredVersion({ version: 2 });
  const input = buildMockRetractInput({ reason: 'not the owner' });
  const version = buildRetractedVersion(latest, input, '2026-12-02T09:00:00.000Z');

  expect(version).toStrictEqual({
    ...latest,
    version: 3,
    change: { kind: 'retracted', reason: 'not the owner' },
    writer: {
      cwd: input.cwd,
      sessionID: input.sessionID,
      agent: input.agent,
      writtenAt: '2026-12-02T09:00:00.000Z',
    },
  });
});
