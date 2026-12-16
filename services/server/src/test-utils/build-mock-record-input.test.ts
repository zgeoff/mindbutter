import { expect, test } from 'bun:test';
import { buildMockRecordInput } from './build-mock-record-input.ts';

test('it builds a decision that holds everywhere', () => {
  expect(buildMockRecordInput().holds).toBe('everywhere');
});

test('it applies overrides on top of the defaults', () => {
  expect(buildMockRecordInput({ holds: 'repo' }).holds).toBe('repo');
});
