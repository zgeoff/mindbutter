import { z } from 'zod';

const writtenSchema = z.object({ decisionID: z.string(), version: z.number() });

// The decision ID and version that a write command printed on stdout.
export function parseWritten(stdout: string) {
  return writtenSchema.parse(JSON.parse(stdout));
}
