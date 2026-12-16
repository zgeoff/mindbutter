import { expect, test } from 'bun:test';
import { buildVectorSnippet } from './build-vector-snippet.ts';

test('it leaves out the title and joins the rest', () => {
  expect(buildVectorSnippet('Title\nDecide this.\nBecause so.', 'Title')).toBe(
    'Decide this. Because so.',
  );
});

test('it keeps a chunk that does not start with the title whole', () => {
  expect(buildVectorSnippet('Because so.\nNothing else.', 'Title')).toBe(
    'Because so. Nothing else.',
  );
});

test('it keeps a chunk whose first word only starts with the title whole', () => {
  expect(buildVectorSnippet('Seedlings need water', 'Seed')).toBe('Seedlings need water');
});

test('it gives the title for a chunk of nothing else', () => {
  expect(buildVectorSnippet('Title', 'Title')).toBe('Title');
});

test('it cuts a long body at 160 characters and ends it with an ellipsis', () => {
  const snippet = buildVectorSnippet(`Title\n${'word '.repeat(100)}`, 'Title');

  expect(snippet).toBe(`${'word '.repeat(32).trimEnd()}…`);
});
