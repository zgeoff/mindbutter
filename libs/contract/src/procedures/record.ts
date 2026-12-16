import { oc } from '@orpc/contract';
import { mcp } from '@orpc/mcp';
import { errors } from '../errors.ts';
import { decisionFieldsSchema } from '../schemas/decision-fields-schema.ts';
import { writerSchema } from '../schemas/writer-schema.ts';
import { writtenSchema } from '../schemas/written-schema.ts';

const meta = mcp.tool({
  name: 'mindbutter_decisions_record',
  title: 'Record a decision of the owner',
  description:
    "Records a decision that the owner made, with the owner's reason and the options they turned down, and returns its decisionID and version. Use it when the owner has chosen something that later agents should follow, such as how to name things, which tool to use or how work gets done. Never record your own choice, because a record is the owner's word to every later agent. To fix a record that misreads the owner, use mindbutter_decisions_correct, and to withdraw a record that was never the owner's decision, use mindbutter_decisions_retract. Write trigger phrases that the owner or an agent would say or type when the decision comes up, such as a package name or a phrase like 'changelog entry', and never a broad word that matches most work, because a phrase that matches often pushes the decision into unrelated work. Set `holds` to 'branch' only for a decision about that branch's own work, and to 'repo' for one that should outlive the branch. When you call it twice with the same input, it records the decision once. After the call, tell the owner in one line the decision's title and its `holds` value, because only the owner can catch a record that misreads them or holds wider than they meant.",
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
});

const input = decisionFieldsSchema.extend(writerSchema.shape);

export const record = oc
  .meta(meta)
  .errors({
    ...errors.notFound,
    ...errors.replacesWider,
    ...errors.noRepo,
    ...errors.noBranch,
  })
  .input(input)
  .output(writtenSchema);
