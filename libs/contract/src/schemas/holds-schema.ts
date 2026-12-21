import { z } from 'zod';

export const holdsSchema = z
  .enum(['session', 'branch', 'repo', 'everywhere'])
  .describe(
    "Where the decision holds. session: this session only, through compactions; the place for plans, permissions and working choices of a long task. branch: the work on the branch it was made on. repo: every later session in the repo, for a standing choice of the owner's. everywhere: every repo, only when the owner's words reach past this repo, never because the wording sounds general.",
  );
