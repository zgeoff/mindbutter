import { oc } from '@orpc/contract';
import { z } from 'zod';
import { buildMCPToolMeta } from '../build-mcp-tool-meta.ts';
import { placeSchema } from '../schemas/place-schema.ts';

const meta = buildMCPToolMeta({
  name: 'mindbutter_decisions_index',
  title: 'Build the index of decisions here',
  description:
    "Builds the index of the owner's decisions that hold where you work, as text with a header that carries your session ID, and returns it with how many decision lines it shows and how many it left out. Use it when your session did not start with the index, or after a compaction cut it from your context. To see the decisions the index left out, use mindbutter_decisions_list. It returns decision titles only, so call mindbutter_decisions_get for a reason.",
  annotations: { readOnlyHint: true },
});

const output = z.object({
  text: z.string().describe('The index text, to read as it is.'),
  shown: z.number().int().describe('How many decision lines the text shows.'),
  dropped: z
    .number()
    .int()
    .describe('How many decision lines the text left out to stay inside its limit.'),
});

export const index = oc.meta(meta).input(placeSchema).output(output);
