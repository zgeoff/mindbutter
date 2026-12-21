import { oc } from '@orpc/contract';
import { z } from 'zod';
import { buildMCPToolMeta } from '../build-mcp-tool-meta.ts';
import { errors } from '../errors.ts';
import { decisionFieldsSchema } from '../schemas/decision-fields-schema.ts';
import { decisionIDSchema } from '../schemas/decision-id-schema.ts';
import { versionSchema } from '../schemas/version-schema.ts';
import { whereSchema } from '../schemas/where-schema.ts';
import { writerSchema } from '../schemas/writer-schema.ts';
import { writtenSchema } from '../schemas/written-schema.ts';

const meta = buildMCPToolMeta({
  name: 'mindbutter_decisions_correct',
  title: 'Correct a recorded decision',
  description:
    "Writes a new version of a recorded decision that applies the changes you give, and returns its decisionID and the new version. Use it to fix a record that misreads the owner, such as a wrong title, reason or place, or to add a link to a decision it replaces. To record a new decision that the owner made in place of an old one, use mindbutter_decisions_record with `replaces`, and to withdraw a record that was never the owner's decision, use mindbutter_decisions_retract. You can correct a retracted decision only with `restore` set to true, which withdraws the retraction. The decision then becomes current, or replaced while a decision that isn't retracted lists it in `replaces`. Change at least one field in every call, a restore included. In `changes`, `replaces` replaces the whole list, and `where` fixes the repo, branch or session the decision holds in. Pass the latest version you read as `latestVersion`. When another write landed first, the call fails with STALE_VERSION, so read the decision again and call again. After the call, tell the owner in one line what you changed, and that you restored the decision when you did, because the owner relies on the record and may not have asked for the change.",
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
});

const changes = decisionFieldsSchema
  .extend({ where: whereSchema })
  .partial()
  .refine(
    (value) => Object.values(value).some((field) => field !== undefined),
    'Give at least one field to change.',
  )
  .describe('The fields to change, each with its new value. Give at least one.');

const reason = z
  .string()
  .min(1)
  .describe('Why the record changes, such as "The owner said this holds in every repo."');

const restore = z
  .literal(true)
  .optional()
  .describe(
    "Pass true to correct a retracted decision. It becomes current, or replaced while a decision that isn't retracted lists it in `replaces`.",
  );

const input = writerSchema.extend({
  decisionID: decisionIDSchema,
  latestVersion: versionSchema,
  changes,
  reason,
  restore,
});

export const correct = oc
  .meta(meta)
  .errors({
    ...errors.notFound,
    ...errors.retracted,
    ...errors.staleVersion,
    ...errors.replacesWider,
    ...errors.replacesCycle,
    ...errors.noRepo,
    ...errors.noBranch,
  })
  .input(input)
  .output(writtenSchema);
