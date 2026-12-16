import { oc } from '@orpc/contract';
import { z } from 'zod';

// Hidden from MCP and from the CLI's help: only the hooks call it.
export const delivered = oc
  .input(z.object({ checkID: z.string().min(1) }))
  .output(z.object({ kind: z.literal('delivered') }));
