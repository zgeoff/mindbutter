import { expect, test } from 'bun:test';
import { buildMockDecisionText } from '../test-utils/build-mock-decision-text.ts';
import { formatPush } from './format-push.ts';

test('it writes a header and a block with the decision and its reason', () => {
  const text = formatPush([
    {
      text: buildMockDecisionText({
        decisionID: 'dec_7Hq2',
        title: 'Release notes name each change a user can see',
        decision: 'Every release note lists each change a user can see.',
        why: 'Users read the notes to decide whether to upgrade.',
      }),
      phrase: 'changelog entry',
    },
  ]);

  expect(text).toBe(
    [
      "mindbutter: a decision of the owner's bears on what you are doing. Follow it, or tell the owner why not.",
      '- dec_7Hq2 Release notes name each change a user can see (matched "changelog entry")',
      '  Every release note lists each change a user can see.',
      '  Why: Users read the notes to decide whether to upgrade.',
    ].join('\n'),
  );
});

test('it cuts a text and a reason longer than 600 characters to 600, the pointer at decisions.get included', () => {
  const text = formatPush([
    {
      text: buildMockDecisionText({ decision: 'd'.repeat(601), why: 'w'.repeat(700) }),
      phrase: 'release notes',
    },
  ]);

  // The pointer, "… read it in full with decisions.get", is 36 characters.
  expect(text.split('\n').slice(2)).toStrictEqual([
    `  ${'d'.repeat(564)}… read it in full with decisions.get`,
    `  Why: ${'w'.repeat(564)}… read it in full with decisions.get`,
  ]);
});

test('it keeps a text of exactly 600 characters whole', () => {
  const text = formatPush([
    { text: buildMockDecisionText({ decision: 'd'.repeat(600) }), phrase: 'release notes' },
  ]);

  expect(text).not.toContain('decisions.get');
});

test('it puts a multi-line text on one line', () => {
  const text = formatPush([
    {
      text: buildMockDecisionText({ decision: 'First line.\n\n  Second   line.' }),
      phrase: 'release notes',
    },
  ]);

  expect(text).toContain('  First line. Second line.\n');
});

test('it shows the last decisions as an ID and a title with the pointer when the push would pass 2,000 characters', () => {
  const long = { decision: 'd'.repeat(601), why: 'w'.repeat(601) };

  const text = formatPush([
    { text: buildMockDecisionText({ decisionID: 'dec_a', ...long }), phrase: 'release notes' },
    { text: buildMockDecisionText({ decisionID: 'dec_b', ...long }), phrase: 'release notes' },
    { text: buildMockDecisionText({ decisionID: 'dec_c', ...long }), phrase: 'release notes' },
  ]);

  expect(text.length).toBeLessThanOrEqual(2000);

  expect(text.split('\n').filter((line) => line.startsWith('- '))).toStrictEqual([
    '- dec_a Release notes name each change a user can see (matched "release notes")',
    '- dec_b Release notes name each change a user can see (matched "release notes") … read it in full with decisions.get',
    '- dec_c Release notes name each change a user can see (matched "release notes") … read it in full with decisions.get',
  ]);
});

test('it stays within 2,000 characters with three decisions of the longest titles and phrases', () => {
  const entries = ['dec_a', 'dec_b', 'dec_c'].map((decisionID) => ({
    text: buildMockDecisionText({
      decisionID,
      title: 't'.repeat(100),
      decision: 'd'.repeat(5000),
      why: 'w'.repeat(5000),
    }),
    phrase: 'p'.repeat(60),
  }));

  expect(formatPush(entries).length).toBeLessThanOrEqual(2000);
});
