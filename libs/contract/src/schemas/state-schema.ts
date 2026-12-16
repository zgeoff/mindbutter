import { z } from 'zod';

export const stateSchema = z
  .enum(['current', 'replaced', 'retracted'])
  .describe(
    "current: the decision stands. replaced: a newer decision replaced it. retracted: it was never the owner's decision.",
  );
