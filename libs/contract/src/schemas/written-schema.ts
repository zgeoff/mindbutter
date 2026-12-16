import { z } from 'zod';

export const writtenSchema = z.object({
  kind: z.enum(['recorded', 'corrected', 'retracted']),
  decisionID: z.string(),
  version: z
    .number()
    .int()
    .describe(
      'The version this write made. Pass it as `latestVersion` to correct or retract the decision later.',
    ),
});
