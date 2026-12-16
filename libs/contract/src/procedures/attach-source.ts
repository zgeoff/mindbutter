import { oc } from '@orpc/contract';
import { z } from 'zod';
import { errors } from '../errors.ts';
import { decisionIDSchema } from '../schemas/decision-id-schema.ts';
import { versionSchema } from '../schemas/version-schema.ts';

const input = z.object({
  decisionID: decisionIDSchema,
  version: versionSchema,
  transcriptPath: z.string().min(1).describe("The path of the session's transcript file."),
  toolUseID: z.string().min(1).describe('The ID of the tool call that wrote the version.'),
});

// Hidden from MCP and from the CLI's help: only the PostToolUse hook calls it.
export const attachSource = oc
  .errors(errors.notFound)
  .input(input)
  .output(z.object({ kind: z.literal('attached') }));
