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
    "Records a decision that the owner made, with the owner's reason and the options they turned down, and returns its decisionID and version. A 'repo' or 'everywhere' record reaches every later agent in that repo or in every repo, unasked, and the owner can't check each one, so a weak record steers many agents wrong. Record at 'repo' or 'everywhere' when the owner sets how work goes from now on, such as 'never deploy on a Friday' or 'this repo skips pull requests', and all three hold: the choice came from the owner, or the owner picked between real options or turned one down; it still matters to an agent doing other work after this task ends; and without the record an agent would ask again or choose otherwise. Record nothing at 'repo' or 'everywhere' when the owner approves a design, a plan or a name you proposed ('sure', 'love it', 'do it'), because the design doc, the code or the pull request carries what was approved. The same holds for work to do, the state of a system, a permission, and a remark about one piece of work. A 'session' record is a scratchpad that keeps a choice through a compaction of a long task and ends with the session, so approvals, plans, permissions and working choices belong there; when the owner gave no reason, give what they agreed to as the reason. Never record your own choice, or the words of a brief another agent wrote, because a record is the owner's word to later agents. To fix a record that misreads the owner, use mindbutter_decisions_correct, and to withdraw a record that was never the owner's decision, use mindbutter_decisions_retract. Before you record, search mindbutter, and record nothing when a decision already covers it in the place this one would hold. Set `holds` to the narrowest place the owner's words support. For a decision about another repo, pass that repo's folder as `cwd`. Write trigger phrases that the owner or an agent would say or type when the decision comes up, such as a package name or a phrase like 'changelog entry', and never a broad word that matches most work, because a phrase that matches often pushes the decision into unrelated work. When you call it twice with the same input, it records the decision once. After the call, tell the owner in one line the decision's title and its `holds` value, because only the owner can catch a record that misreads them or holds wider than they meant.",
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
});

// The default stays off the shared fields, because a correction would then clear the triggers it leaves out.
const input = decisionFieldsSchema.extend({
  ...writerSchema.shape,
  triggers: decisionFieldsSchema.shape.triggers.default([]),
});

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
