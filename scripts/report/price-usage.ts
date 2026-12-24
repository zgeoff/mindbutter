import type { Tokens } from './types.ts';

interface Price {
  readonly input: number;
  readonly cacheWrite: number;
  readonly cacheRead: number;
  readonly output: number;
}

// US dollars per million tokens, from https://platform.claude.com/docs/en/about-claude/pricing on
// 2026-12-24. A cache write is priced as one kept for 5 minutes.
const PRICES: Readonly<Record<string, Price>> = {
  'claude-fable-5-2': { input: 8, cacheWrite: 10, cacheRead: 0.2, output: 40 },
  'claude-fable-5-1': { input: 10, cacheWrite: 12.5, cacheRead: 0.25, output: 50 },
  'claude-fable-5': { input: 10, cacheWrite: 12.5, cacheRead: 1, output: 50 },
  'claude-opus-5-6': { input: 4, cacheWrite: 5, cacheRead: 0.2, output: 20 },
  'claude-opus-5-5': { input: 4, cacheWrite: 5, cacheRead: 0.2, output: 20 },
  'claude-opus-5': { input: 5, cacheWrite: 6.25, cacheRead: 0.5, output: 25 },
  'claude-opus-4-8': { input: 5, cacheWrite: 6.25, cacheRead: 0.5, output: 25 },
  'claude-opus-4-7': { input: 5, cacheWrite: 6.25, cacheRead: 0.5, output: 25 },
  'claude-opus-4-6': { input: 5, cacheWrite: 6.25, cacheRead: 0.5, output: 25 },
  'claude-sonnet-5-6': { input: 2, cacheWrite: 2.5, cacheRead: 0.1, output: 10 },
  'claude-sonnet-5-5': { input: 2, cacheWrite: 2.5, cacheRead: 0.1, output: 10 },
  'claude-sonnet-5': { input: 2, cacheWrite: 2.5, cacheRead: 0.2, output: 10 },
  'claude-sonnet-4-6': { input: 3, cacheWrite: 3.75, cacheRead: 0.3, output: 15 },
  'claude-haiku-5-5': { input: 0.1, cacheWrite: 0.125, cacheRead: 0.01, output: 0.5 },
  'claude-haiku-4-5': { input: 1, cacheWrite: 1.25, cacheRead: 0.1, output: 5 },
};

// Claude Haiku 5.5 charges more for a prompt over this many tokens.
const HAIKU_LONG_PROMPT_TOKENS = 100_000;
const HAIKU_LONG_PRICE: Price = { input: 0.5, cacheWrite: 0.625, cacheRead: 0.05, output: 2.5 };

// The cost of one request. `promptTokens` is the size of the whole prompt, which can be more than
// the tokens priced here. Returns null for a model the table doesn't hold.
export function priceUsage(model: string, tokens: Tokens, promptTokens: number): number | null {
  const total =
    tokens.inputTokens + tokens.outputTokens + tokens.cacheReadTokens + tokens.cacheWriteTokens;

  // a call that never reached a model costs nothing, whatever it was named
  if (total === 0) {
    return 0;
  }

  // a transcript can name a model with its context window or its release date
  const name = model.replace(/(?:-\d{8})?(?:\[[^\]]*\])?$/u, '');
  const isLongHaiku = name === 'claude-haiku-5-5' && promptTokens > HAIKU_LONG_PROMPT_TOKENS;
  const price = isLongHaiku ? HAIKU_LONG_PRICE : PRICES[name];

  if (price === undefined) {
    return null;
  }

  return (
    (tokens.inputTokens * price.input +
      tokens.outputTokens * price.output +
      tokens.cacheReadTokens * price.cacheRead +
      tokens.cacheWriteTokens * price.cacheWrite) /
    1_000_000
  );
}
