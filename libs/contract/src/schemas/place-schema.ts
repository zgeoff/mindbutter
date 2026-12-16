import { z } from 'zod';

export const placeSchema = z.object({
  cwd: z
    .string()
    .startsWith('/')
    .describe(
      "The absolute path of the folder you work in, such as /home/ada/src/kite. mindbutter reads the repo and the branch from it. On the CLI, leave it out to use the shell's current folder.",
    ),
  sessionID: z
    .string()
    .min(1)
    .describe(
      'Your own session ID, copied from the header of the mindbutter index, such as 6c1e0b9a-2f4d-4c8e-9a51-3d7b2e8f1c40. On the CLI, leave it out to use CLAUDE_CODE_SESSION_ID.',
    ),
});
