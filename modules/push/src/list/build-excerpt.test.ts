import { expect, test } from 'bun:test';
import { buildExcerpt } from './build-excerpt.ts';

test('it cuts 200 characters centred on the span', () => {
  const text = `${'a'.repeat(300)}changelog entry${'b'.repeat(300)}`;

  expect(buildExcerpt(text, { start: 300, end: 315 })).toBe(
    `${'a'.repeat(92)}changelog entry${'b'.repeat(93)}`,
  );
});

test('it keeps a short text whole, on one line', () => {
  expect(buildExcerpt('Add a\nChangelog   Entry now.', { start: 6, end: 23 })).toBe(
    'Add a Changelog Entry now.',
  );
});
