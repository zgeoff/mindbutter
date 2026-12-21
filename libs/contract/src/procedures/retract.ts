import { oc } from '@orpc/contract';
import { z } from 'zod';
import { buildMCPToolMeta } from '../build-mcp-tool-meta.ts';
import { errors } from '../errors.ts';
import { decisionIDSchema } from '../schemas/decision-id-schema.ts';
import { versionSchema } from '../schemas/version-schema.ts';
import { writerSchema } from '../schemas/writer-schema.ts';
import { writtenSchema } from '../schemas/written-schema.ts';

const meta = buildMCPToolMeta({
  name: 'mindbutter_decisions_retract',
  title: 'Retract a recorded decision',
  description:
    "Retracts a recorded decision that was never the owner's, such as an agent's own choice or a duplicate, and returns its decisionID and the new version. Use it when the record is not a decision the owner made. To fix a record of the owner's decision that misreads them, use mindbutter_decisions_correct, and when the owner changed their mind, record the new decision with mindbutter_decisions_record and `replaces`. The record stays in the history. A decision that the retracted record replaced stays replaced while another decision that isn't retracted lists it in `replaces`. Otherwise it becomes current, unless it is itself retracted. Pass the latest version you read as `latestVersion`. When another write landed first, the call fails with STALE_VERSION, so read the decision again and call again. After the call, tell the owner in one line which record you withdrew and why, because a retracted decision leaves the index, pushes and default search.",
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
});

const reason = z
  .string()
  .min(1)
  .describe('Why the record is withdrawn, such as "An agent chose this; the owner never did."');

const input = writerSchema.extend({
  decisionID: decisionIDSchema,
  latestVersion: versionSchema,
  reason,
});

export const retract = oc
  .meta(meta)
  .errors({ ...errors.notFound, ...errors.alreadyRetracted, ...errors.staleVersion })
  .input(input)
  .output(writtenSchema);
