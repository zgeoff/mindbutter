import { z } from 'zod';
import { holdsSchema } from './holds-schema.ts';
import { stateSchema } from './state-schema.ts';
import { whereSchema } from './where-schema.ts';

export const decisionSummarySchema = z.object({
  decisionID: z.string(),
  title: z.string(),
  holds: holdsSchema,
  where: whereSchema,
  state: stateSchema,
  version: z.number().int().describe('The latest version.'),
  recordedAt: z.string().describe('When version 1 was written, as ISO 8601 in UTC.'),
});
