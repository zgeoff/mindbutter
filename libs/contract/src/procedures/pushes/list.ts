import { oc } from '@orpc/contract';
import { z } from 'zod';
import { buildMCPToolMeta } from '../../build-mcp-tool-meta.ts';
import { buildSinceSchema } from '../../schemas/build-since-schema.ts';
import { decisionIDSchema } from '../../schemas/decision-id-schema.ts';
import { pushCheckSchema } from '../../schemas/push-check-schema.ts';

const meta = buildMCPToolMeta({
  name: 'mindbutter_pushes_list',
  title: 'List the push log',
  description:
    "Lists the checks that matched the text of a session against the trigger phrases of the owner's decisions, newest first, each with when it ran, its session, the matches and what became of each match. Use it to see what mindbutter pushed to an agent, when and why, and to find a phrase that is too broad. To change a phrase, correct the decision with mindbutter_decisions_correct. It returns at most 500 checks, and each excerpt is read from the transcript now, so it is null when the file is gone.",
  annotations: { readOnlyHint: true },
});

const input = z.object({
  sessionID: z
    .string()
    .min(1)
    .optional()
    .describe('List only the checks of this session. Leave it out to list every session.'),
  decisionID: decisionIDSchema
    .optional()
    .describe('List only the checks that matched this decision. Leave it out for every decision.'),
  since: buildSinceSchema(
    'List only checks made at or after this time, as ISO 8601 in UTC to the millisecond at most, such as 2026-12-01T00:00:00Z.',
  ),
  matchedOnly: z
    .boolean()
    .optional()
    .describe('Set it to true to leave out the checks that matched nothing. It defaults to false.'),
  limit: z
    .number()
    .int()
    .min(1)
    .max(500)
    .optional()
    .describe('The most checks to return, from 1 to 500. Leave it out for 50.'),
});

export const list = oc
  .meta(meta)
  .input(input)
  .output(z.object({ checks: z.array(pushCheckSchema) }));
