import { expect, test } from 'bun:test';
import { buildMockLoggedCheck } from './build-mock-logged-check.ts';

test('it builds a default check that read the first 120 bytes and matched nothing', () => {
  expect(buildMockLoggedCheck()).toStrictEqual({
    checkID: expect.any(String),
    atMs: expect.any(Number),
    sessionID: expect.any(String),
    cwd: '/home/ada/src/kite',
    moment: 'tool',
    source: { transcriptPath: expect.any(String), from: 0, to: 120 },
    promptAt: null,
    matches: [],
  });
});

test('it applies overrides on top of the defaults', () => {
  expect(buildMockLoggedCheck({ checkID: 'chk_other' }).checkID).toBe('chk_other');
});
