import { expect, test } from 'bun:test';
import { parseDecision } from '../parse-decision.ts';
import { buildScoreResponse } from './build-score-response.ts';

test('it builds an answer the mod reads a score and a cost from', () => {
  expect(parseDecision(buildScoreResponse(0.7).text)).toStrictEqual({ score: 0.7, usd: 0.25 });
});
