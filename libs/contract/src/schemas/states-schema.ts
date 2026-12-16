import { z } from 'zod';
import { stateSchema } from './state-schema.ts';

export const statesSchema = z
  .array(stateSchema)
  .describe('The states to include. Leave it out to include only current decisions.');
