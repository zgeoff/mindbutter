import { checkPush } from './check/check-push.ts';
import { listPushes } from './list/list-pushes.ts';
import type { Push, PushDeps } from './types.ts';

// The push module: every rule about matching trigger phrases and logging what was pushed, on the
// ports it is given.
export function createPush(deps: PushDeps): Push {
  return {
    check: (input) => checkPush(deps, input),
    delivered: (checkID) => deps.store.markDelivered(checkID),
    sessionStarted: (sessionID) => deps.store.markSessionStart(sessionID, deps.clock.now()),
    list: (input) => listPushes(deps, input),
  };
}
