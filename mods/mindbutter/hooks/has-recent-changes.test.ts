import { expect, test } from 'bun:test';
import { hasRecentChanges } from './has-recent-changes.ts';

test.each([
  ['u0', 20, true],
  ['u0', 19, false],
  ['u20', 0, true],
  ['gone', 20, false],
  [null, 20, false],
])('it judges an answer read up to %s, with at most %i newer messages, as %p', (id, max, is) => {
  const messages = Array.from({ length: 21 }, (_, index) => ({
    id: `u${index}`,
    text: 'water',
    agentRowsBefore: 0,
  }));

  expect(hasRecentChanges(messages, id, max)).toBe(is);
});
