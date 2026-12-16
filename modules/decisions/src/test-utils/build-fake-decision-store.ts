import invariant from 'tiny-invariant';
import { buildDecisionText } from '../search/build-decision-text.ts';
import { collectQueryWords } from '../search/collect-query-words.ts';
import type {
  DecisionStore,
  DecisionVectors,
  KeywordMatch,
  LatestVersion,
  ReadVersion,
  StoreTransaction,
  StoredVersion,
  Transcript,
  Written,
} from '../types.ts';

interface FakeState {
  versions: ReadVersion[];
  writes: Map<string, Written>;
}

// The in-memory second adapter of DecisionStore. It holds a lock for each transaction and undoes a
// transaction's appends when its work throws. A snapshot reads a copy of the versions taken when it
// opens, and takes no lock.
export function buildFakeDecisionStore(): DecisionStore {
  const state: FakeState = { versions: [], writes: new Map() };

  const vectors = new Map<string, DecisionVectors>();

  let lastTransaction: Promise<void> = Promise.resolve();

  return {
    readSnapshot: (work) => {
      const versions = [...state.versions];

      return work({
        readDecision: (decisionID) => Promise.resolve(collectVersions(versions, decisionID)),
        readLatest: () => Promise.resolve(collectLatest(versions)),
        readKeywordMatches: (query, decisionIDs) =>
          Promise.resolve(collectKeywordMatches(versions, query, decisionIDs)),
      });
    },
    transact: async (work) => {
      const previous = lastTransaction;
      const finished = Promise.withResolvers<void>();

      lastTransaction = finished.promise;

      await previous;

      try {
        return await runTransaction(state, work);
      } finally {
        finished.resolve();
      }
    },
    readDecision: (decisionID) => Promise.resolve(collectVersions(state.versions, decisionID)),
    readLatest: () => Promise.resolve(collectLatest(state.versions)),
    attachSource: (decisionID, version, transcript) => {
      attachTranscript(state.versions, { decisionID, version }, transcript);

      return Promise.resolve();
    },
    readKeywordMatches: (query, decisionIDs) =>
      Promise.resolve(collectKeywordMatches(state.versions, query, decisionIDs)),
    readTexts: (decisionIDs) =>
      Promise.resolve(
        collectLatestVersions(state.versions)
          .filter((version) => decisionIDs.includes(version.decisionID))
          .map((version) => ({
            decisionID: version.decisionID,
            version: version.version,
            text: buildDecisionText(version),
          })),
      ),
    readVectors: () => Promise.resolve(structuredClone([...vectors.values()])),
    writeVectors: (decisionID, version, written) => {
      const latest = collectLatestVersions(state.versions).find(
        (held) => held.decisionID === decisionID,
      );

      if (latest?.version === version) {
        vectors.set(decisionID, { decisionID, version, vectors: structuredClone([...written]) });
      }

      return Promise.resolve();
    },
  };
}

function collectVersions(versions: readonly ReadVersion[], decisionID: string): ReadVersion[] {
  return versions
    .filter((version) => version.decisionID === decisionID)
    .toSorted((first, second) => first.version - second.version)
    .map((version) => structuredClone(version));
}

function collectLatest(versions: readonly ReadVersion[]): LatestVersion[] {
  const latest = new Map<string, ReadVersion>();

  for (const version of versions) {
    const held = latest.get(version.decisionID);

    if (held === undefined || held.version < version.version) {
      latest.set(version.decisionID, version);
    }
  }

  return [...latest.values()].map((version) => {
    const first = versions.find(
      (held) => held.decisionID === version.decisionID && held.version === 1,
    );

    invariant(first !== undefined, 'every decision has a version 1');

    return structuredClone(toLatestVersion(version, first.writer.writtenAt));
  });
}

function toLatestVersion(version: ReadVersion, recordedAt: string): LatestVersion {
  return {
    decisionID: version.decisionID,
    version: version.version,
    change: version.change,
    title: version.title,
    holds: version.holds,
    replaces: version.replaces,
    triggers: version.triggers,
    ownerWords: version.ownerWords,
    writer: version.writer,
    where: version.where,
    recordedAt,
  };
}

// The decisions whose latest version has a word of the query, as FTS5 would read the words, most
// words first and then in the order they were recorded. The snippet is the title.
function collectKeywordMatches(
  versions: readonly ReadVersion[],
  query: string,
  decisionIDs: readonly string[],
): KeywordMatch[] {
  const queryWords = new Set(collectQueryWords(query).flatMap((word) => collectWords(word)));

  return collectLatestVersions(versions)
    .filter((version) => decisionIDs.includes(version.decisionID))
    .map((version) => {
      const words = new Set(
        collectWords([buildDecisionText(version), ...version.triggers].join(' ')),
      );

      return { version, matched: [...queryWords].filter((word) => words.has(word)).length };
    })
    .filter((entry) => entry.matched > 0)
    .toSorted((left, right) => right.matched - left.matched)
    .map((entry) => ({ decisionID: entry.version.decisionID, snippet: entry.version.title }));
}

function collectWords(text: string): string[] {
  return text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

function collectLatestVersions(versions: readonly ReadVersion[]): ReadVersion[] {
  const latest = new Map<string, ReadVersion>();

  for (const version of versions) {
    const held = latest.get(version.decisionID);

    if (held === undefined || held.version < version.version) {
      latest.set(version.decisionID, version);
    }
  }

  return [...latest.values()];
}

async function runTransaction<Result>(
  state: FakeState,
  work: (tx: StoreTransaction) => Promise<Result>,
): Promise<Result> {
  const staged: FakeState = { versions: [...state.versions], writes: new Map(state.writes) };

  const result = await work({
    readDecision: (decisionID) =>
      Promise.resolve(
        collectVersions(staged.versions, decisionID).map((version) => toStoredVersion(version)),
      ),
    readLatest: () => Promise.resolve(collectLatest(staged.versions)),
    readWrite: (requestHash) => Promise.resolve(staged.writes.get(requestHash) ?? null),
    appendVersion: (version, requestHash) => {
      appendStaged(staged, version, requestHash);

      return Promise.resolve();
    },
  });

  // Keep what the work appended and nothing else, so a source attached while it ran stays.
  for (const version of staged.versions.slice(state.versions.length)) {
    state.versions.push(version);
  }

  for (const [requestHash, written] of staged.writes) {
    state.writes.set(requestHash, written);
  }

  return result;
}

function toStoredVersion(version: ReadVersion): StoredVersion {
  const { transcript: _, ...stored } = version;

  return stored;
}

function appendStaged(staged: FakeState, version: StoredVersion, requestHash: string): void {
  if (staged.writes.has(requestHash)) {
    throw new Error('the store already holds a write with this request hash');
  }

  const held = staged.versions.filter((entry) => entry.decisionID === version.decisionID);

  if (version.version !== held.length + 1) {
    throw new Error('versions start at 1 and have no gaps');
  }

  staged.versions.push({ ...structuredClone(version), transcript: null });

  staged.writes.set(requestHash, {
    kind: version.change.kind,
    decisionID: version.decisionID,
    version: version.version,
  });
}

interface VersionKey {
  readonly decisionID: string;
  readonly version: number;
}

function attachTranscript(versions: ReadVersion[], key: VersionKey, transcript: Transcript): void {
  const index = versions.findIndex(
    (held) => held.decisionID === key.decisionID && held.version === key.version,
  );

  const held = versions[index];

  if (held === undefined) {
    throw new Error('the store holds no such version');
  }

  if (held.transcript === null) {
    versions[index] = { ...held, transcript: structuredClone(transcript) };
  }
}
