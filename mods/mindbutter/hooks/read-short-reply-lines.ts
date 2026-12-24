import { buildFailure } from './build-failure.ts';
import { buildLinesPrompt } from './build-lines-prompt.ts';
import { SHORT_REPLY_MAX_TOKENS, SHORT_REPLY_MODEL, SHORT_REPLY_TIMEOUT_MS } from './constants.ts';
import { getAgentText } from './get-agent-text.ts';
import { parseLinesAnswer } from './parse-lines-answer.ts';
import type {
  CompleteResult,
  Failure,
  ModAPI,
  ModelCall,
  ShortReplyLines,
  TypedMessage,
} from './types.ts';

interface ShortReplyAnswers {
  readonly lines: ShortReplyLines;
  readonly modelCalls: readonly ModelCall[];
  readonly failures: readonly Failure[];
}

export async function readShortReplyLines(
  $: Pick<ModAPI, 'model'>,
  batches: readonly (readonly TypedMessage[])[],
  agentRows: readonly string[],
): Promise<ShortReplyAnswers> {
  const answers = await Promise.all(batches.map((batch) => readBatch($, batch, agentRows)));

  return {
    lines: Object.fromEntries(answers.flatMap((answer) => Object.entries(answer.lines))),
    modelCalls: answers.map((answer) => answer.modelCall),
    failures: answers.flatMap((answer) => (answer.failure === null ? [] : [answer.failure])),
  };
}

interface BatchAnswer {
  readonly lines: ShortReplyLines;
  readonly modelCall: ModelCall;
  readonly failure: Failure | null;
}

async function readBatch(
  $: Pick<ModAPI, 'model'>,
  batch: readonly TypedMessage[],
  agentRows: readonly string[],
): Promise<BatchAnswer> {
  const prompt = buildLinesPrompt(
    batch.map((message) => ({
      id: message.id,
      agentText: getAgentText(agentRows, message.agentRowsBefore),
      reply: message.text,
    })),
  );

  const startedAtMs = Date.now();
  let result: CompleteResult;

  try {
    result = await $.model.complete({
      model: SHORT_REPLY_MODEL,
      prompt,
      maxTokens: SHORT_REPLY_MAX_TOKENS,
      timeoutMs: SHORT_REPLY_TIMEOUT_MS,
    });
  } catch (error) {
    const failure = buildFailure('lines-model', error);

    return {
      lines: {},
      modelCall: buildModelCall(null, Date.now() - startedAtMs, failure.reason),
      failure,
    };
  }

  const reason = result.isAnswered
    ? null
    : buildFailure('lines-model', { code: result.reason }).reason;

  const modelCall = buildModelCall(result, Date.now() - startedAtMs, reason);

  if (reason !== null) {
    return { lines: {}, modelCall, failure: { step: 'lines-model', reason } };
  }

  const lines = parseLinesAnswer(
    result.text ?? '',
    batch.map((message) => message.id),
  );

  if (lines === null) {
    return {
      lines: {},
      modelCall,
      failure: { step: 'lines-model', reason: 'unreadable-answer' },
    };
  }

  // a reply with no answer is handed back without its note, and asked about next time
  const isMissed = batch.some((message) => !Object.hasOwn(lines, message.id));

  return {
    lines,
    modelCall,
    failure: isMissed ? { step: 'lines-model', reason: 'missing-answer' } : null,
  };
}

function buildModelCall(
  result: CompleteResult | null,
  durationMs: number,
  reason: string | null,
): ModelCall {
  return {
    job: 'short-reply-lines',
    model: result?.model ?? SHORT_REPLY_MODEL,
    inputTokens: result?.usage.input_tokens ?? 0,
    outputTokens: result?.usage.output_tokens ?? 0,
    cacheReadTokens: result?.usage.cache_read_input_tokens ?? 0,
    cacheWriteTokens: result?.usage.cache_creation_input_tokens ?? 0,
    durationMs,
    isAnswered: reason === null,
    reason,
  };
}
