import { expect, test } from 'bun:test';
import { parseLinesAnswer } from './parse-lines-answer.ts';

test('it reads the answers to the IDs asked, inside a code fence', () => {
  const answer = '```json\n{"u1":"Agreed to\\nrepot.","u2":null,"u9":"Not asked."}\n```';

  expect(parseLinesAnswer(answer, ['u1', 'u2', 'u3'])).toStrictEqual({
    u1: 'Agreed to repot.',
    u2: null,
  });
});

test('it leaves out an ID whose answer is neither a line nor null', () => {
  expect(parseLinesAnswer('{"u1":3}', ['u1'])).toStrictEqual({});
});

test('it returns null for a reply with no JSON object', () => {
  expect(parseLinesAnswer('I cannot say.', ['u1'])).toBeNull();
});
