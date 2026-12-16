import type { WriteResult, Written } from '@mindbutter/decisions';
import { match } from 'ts-pattern';
import { buildRefusalError } from './build-refusal-error.ts';
import type { ErrorConstructors } from './build-refusal-error.ts';

// Returns what a write wrote, or throws the typed error of its refusal.
export function resolveWrite(result: WriteResult, errors: ErrorConstructors): Written {
  return match(result)
    .with({ kind: 'recorded' }, { kind: 'corrected' }, { kind: 'retracted' }, (written) => written)
    .otherwise((refusal) => {
      throw buildRefusalError(refusal, errors);
    });
}
