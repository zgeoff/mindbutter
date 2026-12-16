import { expect, test } from 'bun:test';
import { buildMockLatestVersion } from '../test-utils/build-mock-latest-version.ts';
import { buildMockWhere } from '../test-utils/build-mock-where.ts';
import { pickReplacesRefusal } from './pick-replaces-refusal.ts';

test('it accepts a link to a decision that the candidate covers', () => {
  const candidate = {
    decisionID: 'dec_new',
    holds: 'repo',
    where: buildMockWhere(),
    replaces: ['dec_a'],
  } as const;

  expect(pickReplacesRefusal(candidate, [buildMockLatestVersion({})])).toBeNull();
});

test('it refuses an unknown ID as not found', () => {
  const candidate = {
    decisionID: 'dec_new',
    holds: 'repo',
    where: buildMockWhere(),
    replaces: ['dec_zz'],
  } as const;

  expect(pickReplacesRefusal(candidate, [buildMockLatestVersion({})])).toStrictEqual({
    kind: 'not-found',
    decisionID: 'dec_zz',
  });
});

test('it refuses a link to a decision that the candidate does not cover', () => {
  const candidate = {
    decisionID: 'dec_new',
    holds: 'branch',
    where: buildMockWhere(),
    replaces: ['dec_a'],
  } as const;

  expect(pickReplacesRefusal(candidate, [buildMockLatestVersion({})])).toStrictEqual({
    kind: 'replaces-wider',
    decisionID: 'dec_a',
  });
});

test('it refuses a change that leaves a replacer short of covering the candidate', () => {
  const candidate = {
    decisionID: 'dec_a',
    holds: 'everywhere',
    where: buildMockWhere(),
    replaces: [],
  } as const;

  const replacer = buildMockLatestVersion({
    decisionID: 'dec_b',
    holds: 'repo',
    replaces: ['dec_a'],
  });

  expect(pickReplacesRefusal(candidate, [buildMockLatestVersion({}), replacer])).toStrictEqual({
    kind: 'replaces-wider',
    decisionID: 'dec_a',
  });
});

test('it ignores a replacer that is retracted', () => {
  const candidate = {
    decisionID: 'dec_a',
    holds: 'everywhere',
    where: buildMockWhere(),
    replaces: [],
  } as const;

  const replacer = buildMockLatestVersion({
    decisionID: 'dec_b',
    holds: 'repo',
    replaces: ['dec_a'],
    change: { kind: 'retracted', reason: 'r' },
  });

  expect(pickReplacesRefusal(candidate, [buildMockLatestVersion({}), replacer])).toBeNull();
});

test('it refuses a link that closes a cycle, retracted decisions included', () => {
  const candidate = {
    decisionID: 'dec_a',
    holds: 'repo',
    where: buildMockWhere(),
    replaces: ['dec_b'],
  } as const;

  const other = buildMockLatestVersion({
    decisionID: 'dec_b',
    replaces: ['dec_a'],
    change: { kind: 'retracted', reason: 'r' },
  });

  expect(pickReplacesRefusal(candidate, [buildMockLatestVersion({}), other])).toStrictEqual({
    kind: 'replaces-cycle',
    decisionIDs: ['dec_a', 'dec_b'],
  });
});

test('it refuses a decision that replaces itself', () => {
  const candidate = {
    decisionID: 'dec_a',
    holds: 'repo',
    where: buildMockWhere(),
    replaces: ['dec_a'],
  } as const;

  expect(pickReplacesRefusal(candidate, [buildMockLatestVersion({})])).toStrictEqual({
    kind: 'replaces-cycle',
    decisionIDs: ['dec_a'],
  });
});

test('it reports an unknown ID before a link that is too wide', () => {
  const candidate = {
    decisionID: 'dec_new',
    holds: 'branch',
    where: buildMockWhere(),
    replaces: ['dec_a', 'dec_zz'],
  } as const;

  expect(pickReplacesRefusal(candidate, [buildMockLatestVersion({})])).toMatchObject({
    kind: 'not-found',
  });
});
