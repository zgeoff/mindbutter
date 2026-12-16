import { oc } from '@orpc/contract';
import { z } from 'zod';

// Hidden from MCP and from the CLI's help: only the SessionStart hook calls it.
export const sessionStarted = oc
  .input(z.object({ sessionID: z.string().min(1) }))
  .output(z.object({ kind: z.literal('recorded') }));
