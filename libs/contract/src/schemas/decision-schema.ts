import { z } from 'zod';
import { decisionFieldsSchema } from './decision-fields-schema.ts';
import { stateSchema } from './state-schema.ts';
import { whereSchema } from './where-schema.ts';
import { writerSchema } from './writer-schema.ts';

const changeSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('recorded') }),
  z.object({ kind: z.literal('corrected'), reason: z.string() }),
  z.object({ kind: z.literal('retracted'), reason: z.string() }),
]);

const versionSchema = decisionFieldsSchema.extend({
  version: z.number().int().describe('1, 2, 3, and so on.'),
  change: changeSchema,
  writer: writerSchema.extend({
    writtenAt: z.string().describe('When this version was written, as ISO 8601 in UTC.'),
  }),
  where: whereSchema,
  transcript: z
    .object({ path: z.string(), toolUseID: z.string() })
    .nullable()
    .describe('Where in the transcript the write happened, or null when no hook attached it.'),
});

export const decisionSchema = z.object({
  decisionID: z.string(),
  where: whereSchema,
  state: stateSchema,
  replacedBy: z.array(z.string()),
  versions: z.array(versionSchema).describe('Every version, oldest first.'),
});
