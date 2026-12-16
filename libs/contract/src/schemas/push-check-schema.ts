import { z } from 'zod';

const matchSchema = z.object({
  decisionID: z.string(),
  version: z.number().int().describe('The version of the decision that matched.'),
  phrase: z.string().describe('The trigger phrase that matched.'),
  excerpt: z
    .string()
    .nullable()
    .describe(
      'Up to 200 characters of the text around the match, read from the transcript now. Null when the transcript file is gone or no longer holds the phrase.',
    ),
  outcome: z
    .enum(['prepared', 'pushed', 'already-pushed', 'over-cap'])
    .describe(
      "'pushed' went to the agent. 'prepared' was built, and no hook has reported printing it. 'already-pushed' was skipped because the agent already got this version. 'over-cap' was left out because a check pushes at most 3 decisions.",
    ),
});

export const pushCheckSchema = z.object({
  checkID: z.string(),
  at: z.string().describe('When the check ran, as ISO 8601 in UTC.'),
  sessionID: z.string(),
  cwd: z.string(),
  moment: z.enum(['prompt', 'tool']),
  source: z
    .object({
      transcriptPath: z.string(),
      from: z.number().int(),
      to: z.number().int(),
    })
    .nullable()
    .describe(
      'The byte range of the transcript that the check read, or null for a prompt check with no transcript.',
    ),
  matches: z.array(matchSchema).describe('Empty when nothing matched.'),
});
