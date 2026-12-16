import type { Change } from '@mindbutter/decisions';
import { match } from 'ts-pattern';
import { z } from 'zod';

const changeKindSchema = z.enum(['recorded', 'corrected', 'retracted']);

// The change of a version from its two columns.
export function parseChange(kind: string, reason: string | null): Change {
  return match(changeKindSchema.parse(kind))
    .with('recorded', () => ({ kind: 'recorded' }) as const)
    .with('corrected', () => ({ kind: 'corrected', reason: z.string().parse(reason) }) as const)
    .with('retracted', () => ({ kind: 'retracted', reason: z.string().parse(reason) }) as const)
    .exhaustive();
}
