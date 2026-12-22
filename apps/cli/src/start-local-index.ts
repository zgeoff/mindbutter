import { getLogger } from '@logtape/logtape';
import { createDecisions } from '@mindbutter/decisions';
import type { DecisionStore, Place } from '@mindbutter/decisions';
import { parseServerConfig } from '@mindbutter/server/config';
import { openReadOnlySQLiteStore } from '@mindbutter/store-sqlite';
import { createGitWorkspace } from '@mindbutter/workspace-git';
import { systemClock } from '@zgeoff/std';

// A store with no decisions, for a database file that doesn't exist yet.
const emptyStore: DecisionStore = {
  readSnapshot: (work) =>
    work({
      readDecision: () => Promise.resolve([]),
      readLatest: () => Promise.resolve([]),
      readKeywordMatches: () => Promise.resolve([]),
    }),
  transact: refuseWrite,
  readDecision: () => Promise.resolve([]),
  readLatest: () => Promise.resolve([]),
  attachSource: refuseWrite,
  readKeywordMatches: () => Promise.resolve([]),
  readTexts: () => Promise.resolve([]),
  readVectors: () => Promise.resolve([]),
  writeVectors: refuseWrite,
};

// SQLite waits for a lock on the hook's own thread, so no timer can end the wait. The hook may start
// this 300 ms in and answers by 450 ms, which leaves 50 ms after the longest wait.
const BUSY_TIMEOUT_MS = 100;

// The composition root of a hook that builds the index without the daemon: it opens the database
// file read only, builds only the store and the git workspace, and never loads the encoder. It
// never creates or migrates the file, and a missing file gives an index with no decisions.
export async function startLocalIndex(
  env: Readonly<Record<string, string | undefined>>,
  place: Place,
): Promise<string> {
  // The hook reads the file and never calls the daemon, so a bad port is no reason to refuse.
  const config = parseServerConfig({ ...env, MINDBUTTER_PORT: undefined });

  if (config.kind === 'refused') {
    throw new Error(config.message);
  }

  const logger = getLogger(['mindbutter', 'hook']);

  const opening = openReadOnlySQLiteStore(
    config.config.dbPath,
    BUSY_TIMEOUT_MS,
    logger.getChild('store'),
  );

  const decisions = createDecisions({
    store: opening.kind === 'opened' ? opening.store : emptyStore,
    workspace: createGitWorkspace({ logger: logger.getChild('workspace'), clock: systemClock }),
    clock: systemClock,
    newDecisionID: () => {
      throw new Error('the index never writes');
    },
  });

  try {
    const index = await decisions.readIndex(place);

    return index.text;
  } finally {
    if (opening.kind === 'opened') {
      await opening.close();
    }
  }
}

function refuseWrite(): Promise<never> {
  return Promise.reject(new Error('the index never writes'));
}
