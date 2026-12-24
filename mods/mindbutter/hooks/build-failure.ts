import { isRecord } from './is-record.ts';
import type { Failure, FailureStep } from './types.ts';

// The only reasons a failure records. A code or a name is a string the thrower picks, so one that
// is not on this list could hold a message or a file's contents.
const KNOWN_REASONS: ReadonlySet<unknown> = new Set([
  // file and network codes
  'EACCES',
  'EEXIST',
  'EFBIG',
  'EIO',
  'EISDIR',
  'EMFILE',
  'ENOENT',
  'ENOSPC',
  'ENOTDIR',
  'EPERM',
  'EROFS',
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',

  // error names
  'AbortError',
  'Error',
  'RangeError',
  'SyntaxError',
  'TimeoutError',
  'TypeError',

  // why a model call went unanswered
  'aborted',
  'api-error',
  'empty-reply',
]);

export function buildFailure(step: FailureStep, error: unknown): Failure {
  const named = isRecord(error) ? [error['code'], error['name']] : [];
  const reason = named.find((value) => typeof value === 'string' && KNOWN_REASONS.has(value));

  return { step, reason: typeof reason === 'string' ? reason : 'unknown' };
}
