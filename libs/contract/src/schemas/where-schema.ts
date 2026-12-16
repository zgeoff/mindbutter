import { z } from 'zod';

export const whereSchema = z.object({
  repo: z
    .string()
    .nullable()
    .describe('The repo as host and path, such as github.com/acme/kite, or null outside a repo.'),
  branch: z
    .string()
    .nullable()
    .describe('The branch, or null outside a repo or on a detached HEAD.'),
  sessionID: z.string().min(1).describe('The session the decision was made in.'),
});
