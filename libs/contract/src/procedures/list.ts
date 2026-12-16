import { oc } from '@orpc/contract';
import { mcp } from '@orpc/mcp';
import { z } from 'zod';
import { decisionSummarySchema } from '../schemas/decision-summary-schema.ts';
import { holdsSchema } from '../schemas/holds-schema.ts';
import { placeSchema } from '../schemas/place-schema.ts';
import { statesSchema } from '../schemas/states-schema.ts';

const meta = mcp.tool({
  name: 'mindbutter_decisions_list',
  title: 'List recorded decisions',
  description:
    'Lists recorded decisions, one summary each with its ID, title, rung, place, state and latest version, oldest first. Use it to see what the store holds, or the decisions that the index left out. Give cwd and sessionID together to list only the decisions that hold where you work; leave both out to list every decision in the store. To find a decision by what it says, use mindbutter_decisions_search. It returns summaries only, so call mindbutter_decisions_get for the reason and the rejected options.',
  annotations: { readOnlyHint: true },
});

const holds = holdsSchema
  .optional()
  .describe(
    'List only decisions on this rung. With cwd and sessionID, the rung the index shows a decision on; without, the rung it is stored on.',
  );

// A time records carry, to the millisecond: a finer fraction would be cut off when compared.
const since = z.iso
  .datetime()
  .regex(
    /:\d{2}(?:\.\d{1,3})?Z$/u,
    'Give the time to the millisecond at most, such as 2026-12-01T00:00:00.000Z.',
  )
  .optional()
  .describe(
    'List only decisions recorded at or after this time, as ISO 8601 in UTC to the millisecond at most, such as 2026-12-01T00:00:00Z.',
  );

const input = placeSchema
  .partial()
  .extend({ holds, states: statesSchema.optional(), since })
  .refine(
    (value) => (value.cwd === undefined) === (value.sessionID === undefined),
    'Give cwd and sessionID together, or neither.',
  );

export const list = oc
  .meta(meta)
  .input(input)
  .output(z.object({ decisions: z.array(decisionSummarySchema) }));
