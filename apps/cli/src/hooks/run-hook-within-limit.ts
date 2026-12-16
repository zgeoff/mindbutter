import type { CommandResult } from '@zgeoff/orpc-cli';
import { LOG_LIMIT_MS, appendHookLogWithin } from './append-hook-log-within.ts';
import type { HookAnswer, HookDeps } from './types.ts';

// Every hook answers within a second, counted from the start of the process. Its work gets this
// long, which leaves the hook log its time before the process exits at 900 ms.
const ANSWER_LIMIT_MS = 800;

// Runs a hook's work against the limit. A hook that fails, or gives no answer in time, pushes
// nothing: it prints `{}`, appends one line to the hook log, and exits 0.
export async function runHookWithinLimit(
  deps: HookDeps,
  hook: string,
  work: () => Promise<HookAnswer>,
): Promise<CommandResult> {
  const limit = deps.startTimer(ANSWER_LIMIT_MS);

  const answer = await Promise.race([guard(work), failWhenElapsed(limit.elapsed)]);

  limit.cancel();

  if (answer.kind === 'failed') {
    await appendHookLogWithin(deps, hook, answer.reason, LOG_LIMIT_MS);

    return { kind: 'ok', output: {}, human: answer.reason };
  }

  if (answer.followUp !== undefined) {
    deps.afterOutput(answer.followUp);
  }

  return { kind: 'ok', output: answer.output, human: answer.human };
}

async function guard(work: () => Promise<HookAnswer>): Promise<HookAnswer> {
  try {
    return await work();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    return { kind: 'failed', reason: message };
  }
}

async function failWhenElapsed(elapsed: Promise<void>): Promise<HookAnswer> {
  await elapsed;

  return { kind: 'failed', reason: 'it did not answer within 1 second, so it pushed nothing.' };
}
