import { expect, test } from 'bun:test';
import { buildVectorSnippet } from './build-vector-snippet.ts';

test('it leaves out the title line and joins the rest', () => {
  expect(buildVectorSnippet('Title\nDecide this.\nBecause so.')).toBe('Decide this. Because so.');
});

test('it cuts a long body at 160 characters and ends it with an ellipsis', () => {
  const snippet = buildVectorSnippet(`Title\n${'word '.repeat(100)}`);

  expect(snippet).toBe(`${'word '.repeat(32).trimEnd()}…`);
});
