import { z } from 'zod';

export const decisionIDSchema = z
  .string()
  .min(1)
  .describe(
    "A decision's ID, such as dec_7Hq2, as the tools that write and list decisions return it.",
  );
