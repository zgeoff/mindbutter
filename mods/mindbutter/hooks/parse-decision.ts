import { isRecord } from './is-record.ts';
import { isScore } from './is-score.ts';
import { parseJSON } from './parse-json.ts';

interface Decision {
  // null when the answer holds no score from 0 to 1
  readonly score: number | null;

  // null when the answer doesn't say what it cost
  readonly usd: number | null;
}

export function parseDecision(text: string): Decision {
  const answer = parseJSON(text);
  const answers = getRecord(answer, 'answers');
  const later = getRecord(answers, 'later');
  const usage = getRecord(answer, 'usage');
  const score = later['noul'];
  const cost = usage['cost'];

  return {
    score: isScore(score) ? score : null,
    usd: typeof cost === 'number' ? cost : null,
  };
}

function getRecord(value: unknown, field: string): Readonly<Record<string, unknown>> {
  const held = isRecord(value) ? value[field] : undefined;

  return isRecord(held) ? held : {};
}
