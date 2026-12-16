import { contract } from '@mindbutter/contract';
import type { Decisions } from '@mindbutter/decisions';
import type { Push } from '@mindbutter/push';
import { implement } from '@orpc/server';
import { toExactOptional } from '@zgeoff/std';
import { buildDecisionOutput } from './build-decision-output.ts';
import { buildPushCheckOutput } from './build-push-check-output.ts';
import { buildRefusalError } from './build-refusal-error.ts';
import { resolveWrite } from './resolve-write.ts';

// Wires each procedure of the contract to the decisions module and the push module. A refusal becomes a typed error
// through one function.
export function createRouter(decisions: Decisions, push: Push) {
  const os = implement(contract);

  return os.router({
    decisions: {
      record: os.decisions.record.handler(async (opts) => {
        const result = await decisions.record(opts.input);

        return resolveWrite(result, opts.errors);
      }),

      correct: os.decisions.correct.handler(async (opts) => {
        const { latestVersion, changes, restore, ...rest } = opts.input;

        const result = await decisions.correct({
          ...rest,
          version: latestVersion,
          changes: toExactOptional(changes),
          ...(restore === true ? { restore } : {}),
        });

        return resolveWrite(result, opts.errors);
      }),

      retract: os.decisions.retract.handler(async (opts) => {
        const { latestVersion, ...rest } = opts.input;

        const result = await decisions.retract({ ...rest, version: latestVersion });

        return resolveWrite(result, opts.errors);
      }),

      get: os.decisions.get.handler(async (opts) => {
        const result = await decisions.read(opts.input.decisionID);

        if (result.kind === 'not-found') {
          throw buildRefusalError(result, opts.errors);
        }

        return buildDecisionOutput(result.decision);
      }),

      list: os.decisions.list.handler(async (opts) => {
        const { cwd, sessionID, ...filters } = opts.input;

        const result = await decisions.list({
          ...toExactOptional(filters),
          ...(cwd !== undefined && sessionID !== undefined ? { place: { cwd, sessionID } } : {}),
        });

        return { decisions: [...result.decisions] };
      }),

      search: os.decisions.search.handler(async (opts) => {
        const { cwd, sessionID, ...rest } = opts.input;

        const result = await decisions.readSearch({
          ...toExactOptional(rest),
          place: { cwd, sessionID },
        });

        return { ...result, hits: [...result.hits] };
      }),

      index: os.decisions.index.handler((opts) => decisions.readIndex(opts.input)),

      attachSource: os.decisions.attachSource.handler(async (opts) => {
        const { transcriptPath, toolUseID, ...rest } = opts.input;

        const result = await decisions.attachSource({
          ...rest,
          transcript: { path: transcriptPath, toolUseID },
        });

        if (result.kind === 'not-found') {
          throw buildRefusalError(result, opts.errors);
        }

        return result;
      }),
    },

    pushes: {
      check: os.pushes.check.handler(async (opts) => {
        const result = await push.check(opts.input);

        return { ...result, pushed: [...result.pushed] };
      }),

      delivered: os.pushes.delivered.handler(async (opts) => {
        await push.delivered(opts.input.checkID);

        return { kind: 'delivered' };
      }),

      sessionStarted: os.pushes.sessionStarted.handler(async (opts) => {
        await push.sessionStarted(opts.input.sessionID);

        return { kind: 'recorded' };
      }),

      list: os.pushes.list.handler(async (opts) => {
        const result = await push.list(toExactOptional(opts.input));

        return {
          checks: result.checks.map((check) => buildPushCheckOutput(check)),
        };
      }),
    },
  });
}
