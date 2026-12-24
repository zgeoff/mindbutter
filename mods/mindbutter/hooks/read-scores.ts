import { buildDecisionBody } from './build-decision-body.ts';
import { buildFailure } from './build-failure.ts';
import {
  MAX_FAILED_SCORES,
  SCORE_LANES,
  SCORE_MODEL,
  SCORE_RETRY_WAITS_S,
  SCORE_TIMEOUT_MS,
  SCORE_URL,
} from './constants.ts';
import { parseDecision } from './parse-decision.ts';
import { runInLanes } from './run-in-lanes.ts';
import type { Failure, ModAPI, RelevanceCall, ScoreRequest, Scores } from './types.ts';

interface ScoreAnswers {
  readonly scores: Scores;
  readonly modelCall: RelevanceCall;

  // one for each reason that left a message with no score
  readonly failures: readonly Failure[];
}

// Asks for the score of each message, and stops asking once too many messages have failed.
export async function readScores(
  $: Pick<ModAPI, 'http' | 'process'>,
  requests: readonly ScoreRequest[],
  key: string,
): Promise<ScoreAnswers> {
  const startedAtMs = Date.now();
  const scores: Record<string, number> = {};

  const reasons = new Set<string>();

  let failedMessages = 0;
  let requestCount = 0;
  let failedRequests = 0;
  let usd = 0;
  let unpricedRequests = 0;
  const hasGivenUp = (): boolean => failedMessages >= MAX_FAILED_SCORES;

  await runInLanes(requests, SCORE_LANES, async (request) => {
    let reason = '';

    // the first try waits for nothing
    for (const waitS of [0, ...SCORE_RETRY_WAITS_S]) {
      if (waitS > 0) {
        await runWait($, waitS);
      }

      if (hasGivenUp()) {
        break;
      }

      requestCount += 1;

      const answer = await readScore($, request, key);

      if (answer.usd === null) {
        unpricedRequests += 1;
      } else {
        usd += answer.usd ?? 0;
      }

      if (answer.score !== null) {
        scores[request.id] = answer.score;

        return;
      }

      failedRequests += 1;
      ({ reason } = answer);

      if (!answer.canRetry) {
        break;
      }
    }

    // a message that was never asked about is no failure of its own
    if (reason !== '') {
      failedMessages += 1;

      reasons.add(reason);
    }
  });

  const failures = [...reasons].map((reason) => ({ step: 'scores-model' as const, reason }));

  return {
    scores,
    modelCall: {
      job: 'relevance',
      model: SCORE_MODEL,
      requests: requestCount,
      failedRequests,
      usd,
      unpricedRequests,
      durationMs: Date.now() - startedAtMs,
      isAnswered: failures.length === 0,
      reason: failures[0]?.reason ?? null,
    },
    failures,
  };
}

// `$.clock.sleep` and a timer both spend the hook's 10 seconds. A child process doesn't.
async function runWait($: Pick<ModAPI, 'process'>, seconds: number): Promise<void> {
  try {
    await $.process.run(['sleep', String(seconds)]);
  } catch {
    // with no wait, the next try comes at once
  }
}

interface ScoreAnswer {
  readonly score: number | null;

  // null for an answer that doesn't say its cost, and undefined when no answer came
  readonly usd: number | null | undefined;
  readonly reason: string;
  readonly canRetry: boolean;
}

async function readScore(
  $: Pick<ModAPI, 'http'>,
  request: ScoreRequest,
  key: string,
): Promise<ScoreAnswer> {
  try {
    const response = await $.http.fetch(SCORE_URL, {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: buildDecisionBody(request.state),
      timeoutMs: SCORE_TIMEOUT_MS,

      // a redirect would take the message and the key to another address
      redirect: 'manual',
    });

    if (!response.ok) {
      return {
        score: null,
        usd: undefined,
        reason: `http-${response.status}`,
        canRetry: response.status === 408 || response.status === 429 || response.status >= 500,
      };
    }

    const decision = parseDecision(response.text);

    return { ...decision, reason: 'unreadable-answer', canRetry: true };
  } catch (error) {
    return {
      score: null,
      usd: undefined,
      reason: buildFailure('scores-model', error).reason,
      canRetry: true,
    };
  }
}
