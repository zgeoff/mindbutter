import type { PushCheck } from '@mindbutter/push';

// A check of the push log as the contract's output holds it, with its matches as a mutable list.
export function buildPushCheckOutput(check: PushCheck) {
  return {
    checkID: check.checkID,
    at: check.at,
    sessionID: check.sessionID,
    cwd: check.cwd,
    moment: check.moment,
    source: check.source,
    matches: [...check.matches],
  };
}
