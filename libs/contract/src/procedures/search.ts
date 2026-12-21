import { oc } from '@orpc/contract';
import { z } from 'zod';
import { buildMCPToolMeta } from '../build-mcp-tool-meta.ts';
import { decisionSummarySchema } from '../schemas/decision-summary-schema.ts';
import { placeSchema } from '../schemas/place-schema.ts';
import { statesSchema } from '../schemas/states-schema.ts';

const meta = buildMCPToolMeta({
  name: 'mindbutter_decisions_search',
  title: 'Search the recorded decisions',
  description:
    "Searches the recorded decisions for a question or a topic, and returns the best matches with each one's ID, title, place, state, whether it holds where you work and a snippet. Search before you ask the owner something they may have decided, such as a naming rule, a tool choice or how to word a message. A hit with holdsHere false was decided somewhere else, such as in another repo, so it may not apply to your work. To read a match in full, call mindbutter_decisions_get. To see everything the store holds, use mindbutter_decisions_list. It returns at most 50 matches.",
  annotations: { readOnlyHint: true },
});

const query = z
  .string()
  .min(1)
  .describe("What you want to know, in your own words, such as 'what goes in release notes'.");

const limit = z
  .number()
  .int()
  .min(1)
  .max(50)
  .optional()
  .describe('The most matches to return, from 1 to 50. Leave it out for 10.');

const input = placeSchema.extend({ query, limit, states: statesSchema.optional() });

const searchMode = z
  .enum(['hybrid', 'keyword', 'keyword-fallback'])
  .describe(
    'How the matches were ranked: hybrid by keywords and meaning, keyword by keywords only, keyword-fallback by keywords because the meaning search was not ready.',
  );

const hit = decisionSummarySchema.extend({
  holdsHere: z.boolean().describe('Whether the decision holds where you work.'),
  snippet: z.string().describe('The part of the decision that matched.'),
});

const unencoded = z
  .number()
  .int()
  .describe(
    'How many decisions were ranked by keywords only, because their vectors were not ready.',
  );

const output = z.object({ searchMode, unencoded, hits: z.array(hit) });

export const search = oc.meta(meta).input(input).output(output);
