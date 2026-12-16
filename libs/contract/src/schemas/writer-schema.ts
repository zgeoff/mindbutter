import { z } from 'zod';
import { placeSchema } from './place-schema.ts';

export const writerSchema = placeSchema.extend({
  agent: z.string().min(1).describe("The agent tool you run in, such as 'claude-code' or 'codex'."),
});
