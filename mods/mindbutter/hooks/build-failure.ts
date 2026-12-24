import { isRecord } from './is-record.ts';
import type { Failure, FailureStep } from './types.ts';

export function buildFailure(step: FailureStep, error: unknown): Failure {
  if (!isRecord(error)) {
    return { step, reason: 'unknown' };
  }

  const code = error['code'];
  const name = error['name'];

  if (typeof code === 'string') {
    return { step, reason: code };
  }

  return { step, reason: typeof name === 'string' ? name : 'unknown' };
}
