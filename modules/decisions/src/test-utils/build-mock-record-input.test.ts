import { expect, test } from 'bun:test';
import { buildMockRecordInput } from './build-mock-record-input.ts';

test('it builds a default record input', () => {
  expect(buildMockRecordInput()).toStrictEqual({
    title: expect.any(String),
    decision: expect.any(String),
    why: expect.any(String),
    rejected: [{ option: expect.any(String), why: expect.any(String) }],
    holds: 'repo',
    replaces: [],
    triggers: [expect.any(String)],
    ownerWords: expect.any(String),
    cwd: expect.any(String),
    sessionID: expect.any(String),
    agent: expect.any(String),
  });
});

test('it applies overrides on top of the defaults', () => {
  expect(buildMockRecordInput({ holds: 'session' }).holds).toBe('session');
});
