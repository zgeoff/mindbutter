import { expect, test } from 'bun:test';
import { buildMockStoredVersion } from '../test-utils/build-mock-stored-version.ts';
import { pickWriteTarget } from './pick-write-target.ts';

test('it refuses a decision with no versions as not found', () => {
  const correct = {
    decisionID: 'dec_mock0001',
    version: 1,
    procedure: 'correct',
    restore: false,
  } as const;

  expect(pickWriteTarget([], correct)).toStrictEqual({
    kind: 'not-found',
    decisionID: 'dec_mock0001',
  });
});

test('it picks the first and latest versions', () => {
  const correct = {
    decisionID: 'dec_mock0001',
    version: 1,
    procedure: 'correct',
    restore: false,
  } as const;

  const first = buildMockStoredVersion({ version: 1 });
  const latest = buildMockStoredVersion({ version: 2, change: { kind: 'corrected', reason: 'r' } });

  expect(pickWriteTarget([first, latest], { ...correct, version: 2 })).toStrictEqual({
    kind: 'target',
    first,
    latest,
  });
});

test('it refuses a version that is not the latest as stale', () => {
  const correct = {
    decisionID: 'dec_mock0001',
    version: 1,
    procedure: 'correct',
    restore: false,
  } as const;

  const versions = [
    buildMockStoredVersion({ version: 1 }),
    buildMockStoredVersion({ version: 2, change: { kind: 'corrected', reason: 'r' } }),
  ];

  expect(pickWriteTarget(versions, correct)).toStrictEqual({
    kind: 'stale-version',
    decisionID: 'dec_mock0001',
    current: 2,
  });
});

test('it refuses a correction of a retracted decision without restore', () => {
  const correct = {
    decisionID: 'dec_mock0001',
    version: 1,
    procedure: 'correct',
    restore: false,
  } as const;

  const versions = [buildMockStoredVersion({ change: { kind: 'retracted', reason: 'r' } })];

  expect(pickWriteTarget(versions, correct)).toStrictEqual({
    kind: 'needs-restore',
    decisionID: 'dec_mock0001',
  });
});

test('it accepts a correction of a retracted decision with restore', () => {
  const correct = {
    decisionID: 'dec_mock0001',
    version: 1,
    procedure: 'correct',
    restore: false,
  } as const;

  const versions = [buildMockStoredVersion({ change: { kind: 'retracted', reason: 'r' } })];

  expect(pickWriteTarget(versions, { ...correct, restore: true })).toMatchObject({
    kind: 'target',
  });
});

test('it refuses a retraction of a retracted decision', () => {
  const correct = {
    decisionID: 'dec_mock0001',
    version: 1,
    procedure: 'correct',
    restore: false,
  } as const;

  const versions = [buildMockStoredVersion({ change: { kind: 'retracted', reason: 'r' } })];

  expect(pickWriteTarget(versions, { ...correct, procedure: 'retract' })).toStrictEqual({
    kind: 'already-retracted',
    decisionID: 'dec_mock0001',
  });
});

test('it refuses a retracted decision before a stale version', () => {
  const correct = {
    decisionID: 'dec_mock0001',
    version: 1,
    procedure: 'correct',
    restore: false,
  } as const;

  const versions = [
    buildMockStoredVersion({ version: 3, change: { kind: 'retracted', reason: 'r' } }),
  ];

  expect(pickWriteTarget(versions, { ...correct, version: 1 })).toMatchObject({
    kind: 'needs-restore',
  });
});
