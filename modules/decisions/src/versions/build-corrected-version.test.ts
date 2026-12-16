import { expect, test } from 'bun:test';
import { buildMockCorrectInput } from '../test-utils/build-mock-correct-input.ts';
import { buildMockStoredVersion } from '../test-utils/build-mock-stored-version.ts';
import { buildMockWhere } from '../test-utils/build-mock-where.ts';
import { buildCorrectedVersion } from './build-corrected-version.ts';

test('it applies the changes to the latest version and bumps the version', () => {
  const latest = buildMockStoredVersion({ version: 2 });

  const input = buildMockCorrectInput({
    changes: { title: 'New title', replaces: ['dec_old'] },
    reason: 'typo',
    agent: 'codex',
  });

  const version = buildCorrectedVersion(latest, input, '2026-12-02T09:00:00.000Z');

  expect(version).toStrictEqual({
    ...latest,
    version: 3,
    title: 'New title',
    replaces: ['dec_old'],
    change: { kind: 'corrected', reason: 'typo' },
    writer: {
      cwd: input.cwd,
      sessionID: input.sessionID,
      agent: 'codex',
      writtenAt: '2026-12-02T09:00:00.000Z',
    },
  });
});

test('it copies the latest where unless the changes set it', () => {
  const latest = buildMockStoredVersion();
  const where = buildMockWhere({ repo: 'github.com/acme/other' });
  const kept = buildCorrectedVersion(latest, buildMockCorrectInput(), 'now');
  const fixed = buildCorrectedVersion(latest, buildMockCorrectInput({ changes: { where } }), 'now');

  expect([kept.where, fixed.where]).toStrictEqual([latest.where, where]);
});
