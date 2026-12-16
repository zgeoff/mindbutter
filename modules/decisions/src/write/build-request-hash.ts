import { createHash } from 'node:crypto';
import { isRecord } from '@zgeoff/std';

// The SHA-256 of the procedure's name and its parsed input. Two inputs that differ only in the
// order of their keys give one hash.
export function buildRequestHash(procedure: string, input: unknown): string {
  const text = JSON.stringify([procedure, sortKeys(input)]);

  return createHash('sha256').update(text).digest('hex');
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((entry) => sortKeys(entry));
  }

  if (isRecord(value)) {
    return Object.fromEntries(
      Object.keys(value)
        .toSorted()
        .map((key) => [key, sortKeys(value[key])]),
    );
  }

  return value;
}
