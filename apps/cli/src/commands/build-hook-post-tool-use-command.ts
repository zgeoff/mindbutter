import type { contract } from '@mindbutter/contract';
import type { ExtraCommand } from '@zgeoff/orpc-cli';
import { callPushCheck } from '../hooks/call-push-check.ts';
import { runHookWithinLimit } from '../hooks/run-hook-within-limit.ts';
import type { HookDeps } from '../hooks/types.ts';
import { parsePostToolUseHook } from './parse-post-tool-use-hook.ts';

// `mindbutter hook post-tool-use`: reads a PostToolUse or PostToolUseFailure hook's JSON on stdin,
// attaches an MCP write's place in the transcript, and has the daemon check the agent's new text
// after any tool but mindbutter's own. It exits 0 within a second, with `{}` when it can't answer.
export function buildHookPostToolUseCommand(deps: HookDeps): ExtraCommand<typeof contract> {
  return {
    description:
      "Attaches the transcript place of an MCP write to the version it wrote, and pushes the owner's decisions that match what the agent did. Reads the PostToolUse or PostToolUseFailure hook's JSON on stdin, and always exits 0.",
    args: {},
    run: (context) =>
      runHookWithinLimit(deps, 'post-tool-use', async () => {
        const stdin = await deps.readStdin();

        const outcome = parsePostToolUseHook(stdin);

        if (outcome.kind === 'unreadable') {
          return { kind: 'failed', reason: outcome.message };
        }

        if (outcome.attach !== null) {
          await context.client.decisions.attachSource(outcome.attach);
        }

        if (outcome.check === null) {
          return { kind: 'answered', output: {}, human: 'Nothing to check.' };
        }

        return callPushCheck(deps, context.client, 'post-tool-use', {
          event: outcome.event,
          check: outcome.check,
        });
      }),
  };
}
