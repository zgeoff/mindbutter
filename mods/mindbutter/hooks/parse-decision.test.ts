import { expect, test } from 'bun:test';
import { parseDecision } from './parse-decision.ts';

test.each([
  ['{"answers":{"later":{"noul":0}},"usage":{"cost":0.5}}', { score: 0, usd: 0.5 }],
  ['{"answers":{"later":{"noul":1.2}},"usage":{"cost":0.5}}', { score: null, usd: 0.5 }],
  ['{"answers":{"later":{"noul":"0.4"}}}', { score: null, usd: null }],
  ['{"answers":{"later":{"type":"refusal"}}}', { score: null, usd: null }],
  ['not json', { score: null, usd: null }],
])('it reads the score and the cost of %s', (text, decision) => {
  expect(parseDecision(text)).toStrictEqual(decision);
});
