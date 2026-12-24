import { expect, test } from 'bun:test';
import { parseChangesAnswer } from './parse-changes-answer.ts';

test('it reads the pairs by message ID, and drops a number that names no message', () => {
  const answer =
    '```json\n[{"earlier":[1,9],"later":[3],"what":"beans to peas"},{"earlier":[0],"later":[1.5],"what":"x"}]\n```';

  expect(parseChangesAnswer(answer, ['u1', 'u2', 'u3'])).toStrictEqual([
    { earlierIDs: ['u1'], laterIDs: ['u3'] },
  ]);
});

test('it reads an empty array as no changes', () => {
  expect(parseChangesAnswer('[]', ['u1'])).toStrictEqual([]);
});

test.each(['I found none.', '[{"earlier":[1],"la', '[{"earlier":1,"later":[1]}]'])(
  'it returns null for an answer it cannot read: %s',
  (answer) => {
    expect(parseChangesAnswer(answer, ['u1'])).toBeNull();
  },
);
