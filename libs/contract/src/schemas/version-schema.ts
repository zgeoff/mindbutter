import { z } from 'zod';

export const versionSchema = z
  .number()
  .int()
  .min(1)
  .describe('The latest version of the decision that you read, such as 2.');
