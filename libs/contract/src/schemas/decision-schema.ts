import { z } from 'zod';
import { holdsSchema } from './holds-schema.ts';
import { stateSchema } from './state-schema.ts';
import { storedWhereSchema } from './stored-where-schema.ts';

const changeSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('recorded') }),
  z.object({ kind: z.literal('corrected'), reason: z.string() }),
  z.object({ kind: z.literal('retracted'), reason: z.string() }),
]);

const rejectedSchema = z.object({ option: z.string(), why: z.string() });

// Each version as the store returns it. It checks no input rule, such as a length or a line break,
// so a record written under an older rule still reads back.
const versionSchema = z.object({
  title: z.string().describe('The one line that names the decision.'),
  decision: z.string().describe('What the owner chose.'),
  why: z.string().describe("The owner's reason for the choice."),
  rejected: z.array(rejectedSchema).describe('The options the owner turned down, each with why.'),
  holds: holdsSchema,
  replaces: z.array(z.string()).describe('The ID of each decision this one replaces.'),
  triggers: z
    .array(z.string())
    .describe('The phrases that bring the decision up when someone says or types them.'),
  ownerWords: z
    .string()
    .describe("The start of the owner's message that made the decision, as written."),
  version: z.number().int().describe('1, 2, 3, and so on.'),
  change: changeSchema,
  writer: z.object({
    cwd: z.string().describe('The folder the version was written from.'),
    sessionID: z.string().describe('The session that wrote the version.'),
    agent: z.string().describe('The agent tool that wrote the version.'),
    writtenAt: z.string().describe('When this version was written, as ISO 8601 in UTC.'),
  }),
  where: storedWhereSchema,
  transcript: z
    .object({ path: z.string(), toolUseID: z.string() })
    .nullable()
    .describe('Where in the transcript the write happened, or null when no hook attached it.'),
});

export const decisionSchema = z.object({
  decisionID: z.string(),
  where: storedWhereSchema,
  state: stateSchema,
  replacedBy: z.array(z.string()),
  versions: z.array(versionSchema).describe('Every version, oldest first.'),
});
