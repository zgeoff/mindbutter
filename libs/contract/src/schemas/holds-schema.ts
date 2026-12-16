import { z } from 'zod';

export const holdsSchema = z
  .enum(['session', 'branch', 'repo', 'everywhere'])
  .describe(
    'Where the decision holds. session: this session only. branch: the branch it was made on. repo: every branch of the repo. everywhere: every repo.',
  );
