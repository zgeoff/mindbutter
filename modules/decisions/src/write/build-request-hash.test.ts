import { expect, test } from 'bun:test';
import { buildRequestHash } from './build-request-hash.ts';

test('it gives one hash to inputs that differ only in key order', () => {
  const first = buildRequestHash('record', { one: 1, two: { list: [1, { left: 2, right: 3 }] } });
  const second = buildRequestHash('record', { two: { list: [1, { right: 3, left: 2 }] }, one: 1 });

  expect(first).toBe(second);
});

test('it gives different hashes to different procedures', () => {
  expect(buildRequestHash('record', { one: 1 })).not.toBe(buildRequestHash('correct', { one: 1 }));
});

test('it gives different hashes to different inputs', () => {
  expect(buildRequestHash('record', { one: 1 })).not.toBe(buildRequestHash('record', { one: 2 }));
});

test('it keeps the order of a list', () => {
  const first = buildRequestHash('record', { list: [1, 2] });

  expect(first).not.toBe(buildRequestHash('record', { list: [2, 1] }));
});

test('it gives a SHA-256 hex digest', () => {
  expect(buildRequestHash('record', {})).toMatch(/^[0-9a-f]{64}$/u);
});
