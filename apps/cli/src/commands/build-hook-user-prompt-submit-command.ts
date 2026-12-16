import type { contract } from '@mindbutter/contract';
import type { ExtraCommand } from '@zgeoff/orpc-cli';
import { callPushCheck } from '../hooks/call-push-check.ts';
import { runHookWithinLimit } from '../hooks/run-hook-within-limit.ts';
import type { HookDeps } from '../hooks/types.ts';
import { parseUserPromptSubmitHook } from './parse-user-prompt-submit-hook.ts';

// `mindbutter hook user-prompt-submit`: reads a UserPromptSubmit hook's JSON on stdin, has the daemon
// check the owner's message and the agent's new text, and prints what matched as `additionalContext`
// JSON. It exits 0 within a second, with `{}` and a line in the hook log when it can't answer.
export function buildHookUserPromptSubmitCommand(deps: HookDeps): ExtraCommand<typeof contract> {
  return {
    description:
      "Pushes the owner's decisions that match the owner's message, for a UserPromptSubmit hook. Reads the hook's JSON on stdin, and always exits 0.",
    args: {},
    run: (context) =>
      runHookWithinLimit(deps, 'user-prompt-submit', async () => {
        const stdin = await deps.readStdin();

        const outcome = parseUserPromptSubmitHook(stdin);

        if (outcome.kind === 'unreadable') {
          return { kind: 'failed', reason: outcome.message };
        }

        if (outcome.kind === 'skip') {
          return { kind: 'answered', output: {}, human: 'No transcript to check.' };
        }

        return callPushCheck(deps, context.client, 'user-prompt-submit', {
          event: 'UserPromptSubmit',
          check: outcome.check,
        });
      }),
  };
}
