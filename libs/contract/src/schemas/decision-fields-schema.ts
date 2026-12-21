import { z } from 'zod';
import { holdsSchema } from './holds-schema.ts';

// Every character that starts a new line: LF, VT, FF, CR, NEL, and the line and paragraph separators.
const oneLine = /^[^\n\v\f\r\u0085\u2028\u2029]*$/u;

const rejectedSchema = z.object({
  option: z.string().min(1).describe('An option the owner turned down.'),
  why: z.string().min(1).describe('Why the owner turned it down.'),
});

const triggerSchema = z.string().min(1).max(60).regex(oneLine);

const replacesSchema = z
  .array(z.string().min(1))
  .refine((ids) => new Set(ids).size === ids.length, 'List each decision ID once.')
  .describe(
    'The ID of each decision this one replaces, such as dec_7Hq2. Pass an empty list when it replaces none. Use it only when the owner changed their mind; to fix a mistake in a record, correct that record.',
  );

export const decisionFieldsSchema = z.object({
  title: z
    .string()
    .min(1)
    .max(100)
    .regex(oneLine)
    .describe(
      "One line of 1 to 100 characters that names the decision, such as 'Release notes name each change a user can see'.",
    ),
  decision: z
    .string()
    .min(1)
    .describe('What the owner chose, in your own words, so a later agent can act on it.'),
  why: z
    .string()
    .min(1)
    .describe(
      "The owner's reason for the choice, as the owner gave it. For a session record of an approval or a permission that came with no reason, write what the owner agreed to.",
    ),
  rejected: z
    .array(rejectedSchema)
    .describe(
      'The options the owner turned down. Pass an empty list when the owner weighed no other option.',
    ),
  holds: holdsSchema,
  replaces: replacesSchema,
  triggers: z
    .array(triggerSchema)
    .max(5)
    .describe(
      "0 to 5 phrases, each one line of 1 to 60 characters, that the owner or an agent would say or type when the decision comes up, such as 'changelog entry'.",
    ),
  ownerWords: z
    .string()
    .min(1)
    .max(200)
    .describe(
      "The start of the owner's message that made the decision, copied as written, up to 200 characters. An auditor uses it to find the message in the session's transcript.",
    ),
});
