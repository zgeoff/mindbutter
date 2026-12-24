import type { HTTPResponse } from '../types.ts';

// The decision model's answer for one message.
export function buildScoreResponse(score: number): HTTPResponse {
  return {
    status: 200,
    ok: true,
    headers: {},
    text: JSON.stringify({
      answers: { later: { type: 'noul', noul: score } },
      usage: { cost: 0.25 },
    }),
  };
}
