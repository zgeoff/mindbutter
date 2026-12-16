import { z } from 'zod';

// The place a stored decision holds in, as the store returns it. It checks no input rule, so a
// record written under an older rule still reads back.
export const storedWhereSchema = z.object({
  repo: z
    .string()
    .nullable()
    .describe('The repo as host and path, such as github.com/acme/kite, or null outside a repo.'),
  branch: z
    .string()
    .nullable()
    .describe('The branch, or null outside a repo or on a detached HEAD.'),
  sessionID: z.string().describe('The session the decision was made in.'),
});
