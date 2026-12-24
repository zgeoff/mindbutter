import { MAX_SCORED_AGENT_CHARACTERS, MAX_SCORED_CHARACTERS } from './constants.ts';
import { shortenText } from './shorten-text.ts';
import { sliceTail } from './slice-tail.ts';
import type { DecisionState } from './types.ts';

export function buildDecisionState(
  agentText: string,
  text: string,
  line: string | null,
): DecisionState {
  return {
    agent_message_before: sliceTail(
      agentText.replaceAll(/\s+/gu, ' ').trim(),
      MAX_SCORED_AGENT_CHARACTERS,
    ),
    user_message: shortenText(text, MAX_SCORED_CHARACTERS),
    what_the_reply_settled: line ?? '',
  };
}
