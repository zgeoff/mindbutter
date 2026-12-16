import { oc } from '@orpc/contract';
import { z } from 'zod';
import { decisionIDSchema } from '../../schemas/decision-id-schema.ts';
import { placeSchema } from '../../schemas/place-schema.ts';

const input = placeSchema.extend({
  transcriptPath: z
    .string()
    .min(1)
    .nullable()
    .describe(
      "The path of the session's transcript file, or null when the tool gave none: a prompt check then checks the owner's message alone.",
    ),
  moment: z
    .enum(['prompt', 'tool'])
    .describe("'prompt' when the owner has just sent a message, 'tool' after a tool call."),
  prompt: z
    .string()
    .nullable()
    .describe("The owner's message on the 'prompt' moment, and null on the 'tool' moment."),
});

const output = z.object({
  checkID: z.string().min(1).describe('The ID of this check in the push log.'),
  context: z
    .string()
    .nullable()
    .describe('The text to add to the agent context, or null when nothing matched.'),
  pushed: z.array(decisionIDSchema).describe('The decisions the context carries.'),
});

// Hidden from MCP and from the CLI's help: only the hooks call it.
export const check = oc.input(input).output(output);
