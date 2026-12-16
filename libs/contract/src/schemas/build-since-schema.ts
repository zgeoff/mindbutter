import { z } from 'zod';

// An optional time that records carry, to the millisecond: a finer fraction would be cut off when
// compared.
export function buildSinceSchema(description: string) {
  return z.iso
    .datetime()
    .regex(
      /:\d{2}(?:\.\d{1,3})?Z$/u,
      'Give the time to the millisecond at most, such as 2026-12-01T00:00:00.000Z.',
    )
    .optional()
    .describe(description);
}
