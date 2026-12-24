import { SCORE_MODEL } from './constants.ts';
import type { DecisionState } from './types.ts';

// The wording was tested against the model, so it changes only with a new test of it.
const INSTRUCTIONS =
  'Could this message still matter later in the session, in different work, after the thing it answers is done? It could when it holds a standing permission or a limit, a way the user wants work done, checked or reported, a choice or a direction that later work must follow, a fact the agent will need again, or a correction of how the agent behaves. It could not when it is only a question, a status check, a greeting or a reaction, a go-ahead for one thing that is then done, or a one-time request.';

export function buildDecisionBody(state: DecisionState): string {
  return JSON.stringify({
    model: SCORE_MODEL,

    // a privacy rule: only a provider that keeps nothing may read the user's messages
    provider: { zdr: true, data_collection: 'deny' },
    state,
    questions: { later: { type: 'noul', instructions: INSTRUCTIONS } },
  });
}
