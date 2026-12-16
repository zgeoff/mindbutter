import type { Refusal } from '@mindbutter/decisions';
import invariant from 'tiny-invariant';
import { match } from 'ts-pattern';

interface DecisionIDData {
  readonly data: { readonly decisionID: string };
}

interface StaleVersionData {
  readonly data: { readonly decisionID: string; readonly current: number };
}

interface CwdData {
  readonly data: { readonly cwd: string };
}

interface CycleData {
  readonly data: { readonly decisionIDs: string[] };
}

// The error constructors a procedure declares, which each take the error's data.
export interface ErrorConstructors {
  readonly NOT_FOUND?: (options: DecisionIDData) => Error;
  readonly STALE_VERSION?: (options: StaleVersionData) => Error;
  readonly RETRACTED?: (options: DecisionIDData) => Error;
  readonly ALREADY_RETRACTED?: (options: DecisionIDData) => Error;
  readonly NO_REPO?: (options: CwdData) => Error;
  readonly NO_BRANCH?: (options: CwdData) => Error;
  readonly REPLACES_CYCLE?: (options: CycleData) => Error;
  readonly REPLACES_WIDER?: (options: DecisionIDData) => Error;
}

// The one place a refusal of the decisions module becomes the contract's typed error. A procedure
// passes the error constructors it declares, and a refusal it doesn't declare is a bug.
export function buildRefusalError(refusal: Refusal, errors: ErrorConstructors): Error {
  const notFound = errors.NOT_FOUND;
  const stale = errors.STALE_VERSION;
  const retracted = errors.RETRACTED;
  const alreadyRetracted = errors.ALREADY_RETRACTED;
  const noRepo = errors.NO_REPO;
  const noBranch = errors.NO_BRANCH;
  const cycle = errors.REPLACES_CYCLE;
  const wider = errors.REPLACES_WIDER;

  const error = match(refusal)
    .with({ kind: 'not-found' }, (found) => notFound?.({ data: { decisionID: found.decisionID } }))
    .with({ kind: 'already-retracted' }, (found) =>
      alreadyRetracted?.({ data: { decisionID: found.decisionID } }),
    )
    .with({ kind: 'needs-restore' }, (found) =>
      retracted?.({ data: { decisionID: found.decisionID } }),
    )
    .with({ kind: 'stale-version' }, (found) =>
      stale?.({ data: { decisionID: found.decisionID, current: found.current } }),
    )
    .with({ kind: 'replaces-wider' }, (found) =>
      wider?.({ data: { decisionID: found.decisionID } }),
    )
    .with({ kind: 'replaces-cycle' }, (found) =>
      cycle?.({ data: { decisionIDs: [...found.decisionIDs] } }),
    )
    .with({ kind: 'no-repo' }, (found) => noRepo?.({ data: { cwd: found.cwd } }))
    .with({ kind: 'no-branch' }, (found) => noBranch?.({ data: { cwd: found.cwd } }))
    .exhaustive();

  invariant(error !== undefined, `the procedure declares no error for the ${refusal.kind} refusal`);

  return error;
}
