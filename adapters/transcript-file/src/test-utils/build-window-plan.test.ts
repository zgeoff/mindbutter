import { expect, test } from 'bun:test';
import { buildWindowPlan } from './build-window-plan.ts';

test('it builds a plan of a whole read to the end of the file', () => {
  expect(buildWindowPlan()).toStrictEqual({
    readFrom: 100,
    end: 120,
    needsAlignment: false,
    requiresNewlineEnd: true,
  });
});

test('it applies overrides on top of the defaults', () => {
  expect(buildWindowPlan({ needsAlignment: true }).needsAlignment).toBe(true);
});
