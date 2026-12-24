import { expect, test } from 'bun:test';
import { priceUsage } from './price-usage.ts';

test.each([
  ['claude-sonnet-5-6', 0, 14.6],
  ['claude-opus-5-6[1m]', 0, 29.2],
  ['claude-haiku-4-5-20251001', 0, 7.35],
  ['claude-haiku-5-5', 100_000, 0.735],
  ['claude-haiku-5-5', 100_001, 3.675],
])('it prices a million tokens of each kind on %s', (model, promptTokens, usd) => {
  const million = {
    inputTokens: 1_000_000,
    outputTokens: 1_000_000,
    cacheReadTokens: 1_000_000,
    cacheWriteTokens: 1_000_000,
  };

  expect(priceUsage(model, million, promptTokens)).toBeCloseTo(usd, 6);
});

test('it returns null for a model with no price', () => {
  const tokens = { inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0 };

  expect(priceUsage('claude-unknown-9', tokens, 0)).toBeNull();
});

test('it prices a call with no tokens at nothing, whatever the model', () => {
  const none = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 };

  expect(priceUsage('sonnet', none, 0)).toBe(0);
});
