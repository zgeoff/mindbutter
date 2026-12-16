import { HOOK_LIMIT_MS } from './hook-limit-ms.ts';
import { runBoundedCall } from './run-bounded-call.ts';
import type { Client, HookAnswer, HookDeps, PushCheckCall, PushHookEvent } from './types.ts';

export interface PushCheckRequest {
  readonly event: PushHookEvent;
  readonly check: PushCheckCall;
}

// Asks the daemon to check the new text, and answers with the push as `additionalContext` JSON, or
// with `{}` when nothing matched. Once the output is written, it tells the daemon that the push was
// printed, so the daemon logs it as pushed.
export async function callPushCheck(
  deps: HookDeps,
  client: Client,
  hook: string,
  call: PushCheckRequest,
): Promise<HookAnswer> {
  const result = await client.pushes.check(call.check);

  if (result.context === null) {
    return { kind: 'answered', output: {}, human: 'Nothing to push.' };
  }

  deps.afterOutput(() =>
    runBoundedCall(deps, hook, HOOK_LIMIT_MS, () =>
      client.pushes.delivered({ checkID: result.checkID }),
    ),
  );

  return {
    kind: 'answered',
    output: {
      hookSpecificOutput: { hookEventName: call.event, additionalContext: result.context },
    },
    human: result.context,
  };
}
