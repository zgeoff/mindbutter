import type { Clock } from '@zgeoff/std';

export type DecisionID = string;

export type Holds = 'session' | 'branch' | 'repo' | 'everywhere';

export type State = 'current' | 'replaced' | 'retracted';

export interface Place {
  readonly cwd: string;
  readonly sessionID: string;
}

export interface Writer extends Place {
  readonly agent: string;
}

export interface Rejected {
  readonly option: string;
  readonly why: string;
}

export interface DecisionFields {
  readonly title: string;
  readonly decision: string;
  readonly why: string;
  readonly rejected: readonly Rejected[];
  readonly holds: Holds;
  readonly replaces: readonly DecisionID[];
  readonly triggers: readonly string[];
  readonly ownerWords: string;
}

export interface Where {
  readonly repo: string | null;
  readonly branch: string | null;
  readonly sessionID: string;
}

export type Change =
  | { readonly kind: 'recorded' }
  | { readonly kind: 'corrected'; readonly reason: string }
  | { readonly kind: 'retracted'; readonly reason: string };

export interface Transcript {
  readonly path: string;
  readonly toolUseID: string;
}

export interface DecisionVersion extends DecisionFields {
  readonly version: number;
  readonly change: Change;

  // ISO 8601, UTC.
  readonly writer: Writer & { readonly writtenAt: string };
  readonly where: Where;

  // Null shows that no hook attached a source.
  readonly transcript: Transcript | null;
}

export interface Decision {
  readonly decisionID: DecisionID;

  // The latest version's.
  readonly where: Where;
  readonly state: State;
  readonly replacedBy: readonly DecisionID[];

  // Oldest first.
  readonly versions: readonly DecisionVersion[];
}

export type RecordInput = DecisionFields & Writer;

export type CorrectInput = Writer & {
  readonly decisionID: DecisionID;

  // The latest version the writer read.
  readonly version: number;

  // `replaces` replaces the whole list, and `where` fixes where the decision holds.
  readonly changes: Partial<DecisionFields & { readonly where: Where }>;
  readonly reason: string;

  // Required to correct a retracted decision. It becomes current, or replaced while a decision that
  // isn't retracted lists it in `replaces`.
  readonly restore?: true;
};

export type RetractInput = Writer & {
  readonly decisionID: DecisionID;
  readonly version: number;
  readonly reason: string;
};

export interface AttachSourceInput {
  readonly decisionID: DecisionID;
  readonly version: number;
  readonly transcript: Transcript;
}

export interface Written {
  readonly kind: 'recorded' | 'corrected' | 'retracted';
  readonly decisionID: DecisionID;
  readonly version: number;
}

export type Refusal =
  | { readonly kind: 'not-found'; readonly decisionID: DecisionID }
  | { readonly kind: 'already-retracted'; readonly decisionID: DecisionID }
  | { readonly kind: 'needs-restore'; readonly decisionID: DecisionID }
  | {
      readonly kind: 'stale-version';
      readonly decisionID: DecisionID;
      readonly current: number;
    }

  // The decision that this one doesn't cover.
  | { readonly kind: 'replaces-wider'; readonly decisionID: DecisionID }

  // The IDs of the cycle, in link order from the corrected decision.
  | { readonly kind: 'replaces-cycle'; readonly decisionIDs: readonly DecisionID[] }
  | { readonly kind: 'no-repo'; readonly cwd: string }
  | { readonly kind: 'no-branch'; readonly cwd: string };

export type WriteResult = Written | Refusal;

export type ReadResult =
  | { readonly kind: 'found'; readonly decision: Decision }
  | { readonly kind: 'not-found'; readonly decisionID: DecisionID };

export type AttachResult =
  | { readonly kind: 'attached' }
  | { readonly kind: 'not-found'; readonly decisionID: DecisionID };

// What the store keeps of a version: everything but the source, which a hook adds later.
export type StoredVersion = Omit<DecisionVersion, 'transcript'> & {
  readonly decisionID: DecisionID;
};

// A stored version read back, with the source the hook attached, or null.
export type ReadVersion = StoredVersion & { readonly transcript: Transcript | null };

// The latest version of a decision, without its long text.
export type LatestVersion = Omit<StoredVersion, 'decision' | 'why' | 'rejected'> & {
  // Version 1's writtenAt.
  readonly recordedAt: string;
};

export interface StoreTransaction {
  readonly readDecision: (decisionID: DecisionID) => Promise<StoredVersion[]>;
  readonly readLatest: () => Promise<LatestVersion[]>;
  readonly readWrite: (requestHash: string) => Promise<Written | null>;
  readonly appendVersion: (version: StoredVersion, requestHash: string) => Promise<void>;
}

export interface StoreSnapshot {
  readonly readDecision: (decisionID: DecisionID) => Promise<ReadVersion[]>;
  readonly readLatest: () => Promise<LatestVersion[]>;

  // As `DecisionStore.readKeywordMatches`, on the versions that this snapshot holds.
  readonly readKeywordMatches: (
    query: string,
    decisionIDs: readonly DecisionID[],
  ) => Promise<KeywordMatch[]>;
}

export interface DecisionStore {
  // Runs `work` against one snapshot of the store, which no write that lands while `work` runs
  // changes. It takes no write lock.
  readonly readSnapshot: <Result>(
    work: (snapshot: StoreSnapshot) => Promise<Result>,
  ) => Promise<Result>;

  // Runs `work` in one write transaction, which holds the write lock before `work` reads anything.
  // Calls that overlap run one after another. A throw from `work` undoes every append.
  readonly transact: <Result>(work: (tx: StoreTransaction) => Promise<Result>) => Promise<Result>;

  // Oldest first; empty when the decision is unknown.
  readonly readDecision: (decisionID: DecisionID) => Promise<ReadVersion[]>;

  // The highest-numbered version of every decision.
  readonly readLatest: () => Promise<LatestVersion[]>;

  // Changes nothing when the version already has a source.
  readonly attachSource: (
    decisionID: DecisionID,
    version: number,
    transcript: Transcript,
  ) => Promise<void>;

  // Every match of the query among `decisionIDs`, best first, with no limit: the module filters and
  // cuts. Matches the latest version's title, decision, why, rejected options and trigger phrases.
  readonly readKeywordMatches: (
    query: string,
    decisionIDs: readonly DecisionID[],
  ) => Promise<KeywordMatch[]>;

  // The text that `buildDecisionText` builds from each latest version of the decisions.
  readonly readTexts: (decisionIDs: readonly DecisionID[]) => Promise<DecisionText[]>;

  // One entry for each decision that has vectors, with one vector for each chunk of its text.
  readonly readVectors: () => Promise<DecisionVectors[]>;

  // Replaces the decision's vectors when `version` is its latest version; otherwise changes nothing.
  readonly writeVectors: (
    decisionID: DecisionID,
    version: number,
    vectors: readonly Int8Array[],
  ) => Promise<void>;
}

export interface KeywordMatch {
  readonly decisionID: DecisionID;
  readonly snippet: string;
}

export interface DecisionText {
  readonly decisionID: DecisionID;
  readonly version: number;
  readonly text: string;
}

export interface DecisionVectors {
  readonly decisionID: DecisionID;

  // The version whose text was encoded.
  readonly version: number;
  readonly vectors: readonly Int8Array[];
}

export type EncodeAs = 'query' | 'document';

export interface Encoder {
  // One vector for each text, in order, each L2-normalised.
  readonly encode: (texts: readonly string[], as: EncodeAs) => Promise<Float32Array[]>;

  // Splits a text longer than the encoder reads whole into chunks it does read whole.
  readonly splitText: (text: string) => string[];
}

export interface SemanticSearch {
  readonly encoder: Encoder;

  // Called with an error of the encoder that search or a write survives.
  readonly onError: (error: unknown) => void;
}

export type WorkspaceRead =
  | { readonly kind: 'repo'; readonly repo: string; readonly branch: string | null }
  | { readonly kind: 'no-repo' };

export interface Workspace {
  // 'no-repo' when `cwd` is not in a repo; throws when git itself fails.
  readonly read: (cwd: string) => Promise<WorkspaceRead>;
}

export type DecisionIDSource = () => DecisionID;

export interface DecisionsDeps {
  readonly store: DecisionStore;
  readonly workspace: Workspace;
  readonly clock: Pick<Clock, 'now'>;
  readonly newDecisionID: DecisionIDSource;

  // Absent, search ranks by keywords alone.
  readonly semantic?: SemanticSearch;
}

export interface Decisions {
  readonly record: (input: RecordInput) => Promise<WriteResult>;
  readonly correct: (input: CorrectInput) => Promise<WriteResult>;
  readonly retract: (input: RetractInput) => Promise<WriteResult>;
  readonly read: (decisionID: DecisionID) => Promise<ReadResult>;
  readonly attachSource: (input: AttachSourceInput) => Promise<AttachResult>;
  readonly list: (input: ListInput) => Promise<ListResult>;
  readonly readSearch: (input: SearchInput) => Promise<SearchResult>;
  readonly readIndex: (place: Place) => Promise<IndexResult>;
}

export interface DecisionSummary {
  readonly decisionID: DecisionID;

  // The latest version's.
  readonly title: string;
  readonly holds: Holds;
  readonly where: Where;
  readonly state: State;
  readonly version: number;

  // Version 1's writtenAt.
  readonly recordedAt: string;
}

export interface ListInput {
  // With a place, only decisions that hold there, each on the rung the index shows it on.
  readonly place?: Place;

  // With a place, the rung the index shows a decision on; without, its stored rung.
  readonly holds?: Holds;

  // Defaults to the current decisions.
  readonly states?: readonly State[];

  // Recorded at or after.
  readonly since?: string;
}

export interface ListResult {
  readonly decisions: readonly DecisionSummary[];
}

export interface SearchInput {
  readonly place: Place;
  readonly query: string;

  // Defaults to 10.
  readonly limit?: number;

  // Defaults to the current decisions.
  readonly states?: readonly State[];
}

export type SearchHit = DecisionSummary & {
  readonly holdsHere: boolean;
  readonly snippet: string;
};

export interface SearchResult {
  readonly searchMode: 'hybrid' | 'keyword' | 'keyword-fallback';

  // Decisions ranked by keywords only, because their vectors weren't ready.
  readonly unencoded: number;
  readonly hits: readonly SearchHit[];
}

export interface IndexResult {
  readonly text: string;

  // Decision lines only.
  readonly shown: number;
  readonly dropped: number;
}
