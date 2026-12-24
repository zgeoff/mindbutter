import { buildFailure } from './build-failure.ts';
import { KEY_TIMEOUT_MS } from './constants.ts';
import type { Failure, ModAPI } from './types.ts';

type KeyAnswer =
  | { readonly key: string; readonly failure: null }
  | { readonly key: null; readonly failure: Failure };

// The key that the command prints. No failure quotes the command or what it printed.
export async function readKey($: Pick<ModAPI, 'process'>, command: string): Promise<KeyAnswer> {
  try {
    const result = await $.process.run(['sh', '-c', command], { timeoutMs: KEY_TIMEOUT_MS });

    if (result.exitCode !== 0) {
      return { key: null, failure: { step: 'scores-key', reason: 'command-failed' } };
    }

    const key = result.stdout.trim();

    return /^\S+$/u.test(key)
      ? { key, failure: null }
      : { key: null, failure: { step: 'scores-key', reason: 'no-key' } };
  } catch (error) {
    return { key: null, failure: buildFailure('scores-key', error) };
  }
}
