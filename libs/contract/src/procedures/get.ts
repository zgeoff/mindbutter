import { oc } from '@orpc/contract';
import { z } from 'zod';
import { buildMCPToolMeta } from '../build-mcp-tool-meta.ts';
import { errors } from '../errors.ts';
import { decisionIDSchema } from '../schemas/decision-id-schema.ts';
import { decisionSchema } from '../schemas/decision-schema.ts';

const meta = buildMCPToolMeta({
  name: 'mindbutter_decisions_get',
  title: 'Read one decision with its history',
  description:
    "Reads one decision with its state, what replaced it and every version, oldest first, and returns each version's fields, writer and write time. Use it to see the owner's whole reason for a decision, or before you correct or retract it, to learn its latest version. To find a decision you have no ID for, use mindbutter_decisions_search or mindbutter_decisions_list. A version whose transcript is null shows that no hook attached its source.",
  annotations: { readOnlyHint: true },
});

export const get = oc
  .meta(meta)
  .errors(errors.notFound)
  .input(z.object({ decisionID: decisionIDSchema }))
  .output(decisionSchema);
