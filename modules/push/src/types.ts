import type { DecisionID, Place, Where, Workspace } from '@mindbutter/decisions';
import type { Clock } from '@zgeoff/std';

export type Moment = 'prompt' | 'tool';

// What became of a match. A check logs `prepared` when it commits, and `pushed` once the hook has
// printed the push and reported it.
export type Outcome = 'prepared' | 'pushed' | 'already-pushed' | 'over-cap';

// A decision that holds at the place, with the trigger phrases that matched.
export interface TriggerMatch {
  readonly decisionID: DecisionID;
  readonly version: number;

  // Version 1's writtenAt.
  readonly recordedAt: string;

  // The number of words the matcher finds in each phrase the version lists.
  readonly wordCounts: ReadonlyMap<string, number>;

  // The phrases that matched, in the order the decision lists them. Empty for a decision the caller
  // asked for by ID that matched nothing this time.
  readonly phrases: readonly string[];
}

// What a push shows of a decision version.
export interface DecisionText {
  readonly decisionID: DecisionID;
  readonly version: number;
  readonly title: string;
  readonly decision: string;
  readonly why: string;
}

// Where a phrase stands in one of several texts: the text's index, and the phrase's first character
// and the character after its last.
export interface PhraseSpan {
  readonly textIndex: number;
  readonly start: number;
  readonly end: number;
}

export interface PushedVersion {
  readonly decisionID: DecisionID;
  readonly version: number;
}

export interface PreparedMatch extends PushedVersion {
  readonly phrase: string;

  // When the check that prepared it ran.
  readonly atMs: number;
}

// What the log holds about a session, since its last start. A check counts as after the start when
// it committed after the start was marked, whatever their times.
export interface PushHistory {
  // The versions a hook reported as printed, and the versions the session wrote, whose text its
  // agent already holds.
  readonly delivered: readonly PushedVersion[];

  // For each decision, the newest match left `prepared` since the time asked for, when no hook
  // reported its version as printed. Newest first.
  readonly prepared: readonly PreparedMatch[];
}

export interface LoggedMatch extends PushedVersion {
  readonly phrase: string;
  readonly outcome: Outcome;
}

// A check as the log holds it.
export interface LoggedCheck {
  readonly checkID: string;
  readonly atMs: number;
  readonly sessionID: string;
  readonly cwd: string;
  readonly moment: Moment;

  // The transcript and the byte range of it that the check read, or null for a prompt check that
  // had no transcript.
  readonly source: TranscriptRange | null;

  // On a prompt check with a transcript, the byte offset the owner's message goes in at: the
  // transcript's size when the check read it, as the tool writes the message after the hook.
  readonly promptAt: number | null;
  readonly matches: readonly LoggedMatch[];
}

export interface TranscriptRange {
  readonly transcriptPath: string;
  readonly from: number;
  readonly to: number;
}

// What a commit checks inside its transaction.
export interface CommitGuard {
  // The cursor the check read from. The commit writes nothing when the cursor has moved since. Null
  // for a check with no transcript, which has no cursor.
  readonly expectedCursor: number | null;

  // A match the check would log `prepared` is logged `already-pushed` when another check of the
  // session logged the same version `prepared` at or after this time, or a hook reported it printed
  // since the session's last start. A concurrent check is then already pushing it.
  readonly inFlightSinceMs: number;
}

export type CommitResult =
  | { readonly kind: 'committed'; readonly matches: readonly LoggedMatch[] }
  | { readonly kind: 'cursor-moved' };

export interface PushListQuery {
  readonly sessionID?: string | undefined;
  readonly decisionID?: DecisionID | undefined;
  readonly sinceMs?: number | undefined;
  readonly matchedOnly?: boolean | undefined;
  readonly limit: number;
}

// The log and the matcher, on the database file the decisions share. Adapters: store-sqlite, and an
// in-memory fake for tests.
export interface PushStore {
  // The current decisions that hold at `where`, each with the trigger phrases that match a text, and
  // each decision in `alsoDecisionIDs` that holds there, matched or not. A phrase matches a text
  // when its words appear in the text in the same order and next to each other.
  readonly matchTriggers: (
    texts: readonly string[],
    where: Where,
    alsoDecisionIDs: readonly DecisionID[],
  ) => Promise<TriggerMatch[]>;

  // The text of each version asked for that is still current, in one snapshot. A version that a
  // later write replaced, retracted or corrected is left out.
  readonly readDecisionTexts: (versions: readonly PushedVersion[]) => Promise<DecisionText[]>;

  // Where the phrase first matches, by the same rule as `matchTriggers`, in the first text that holds
  // it, or null when none does.
  readonly readPhraseSpan: (texts: readonly string[], phrase: string) => Promise<PhraseSpan | null>;

  // 0 for a session and transcript with no cursor.
  readonly readCursor: (sessionID: string, transcriptPath: string) => Promise<number>;

  // What the session's log holds since its last start, with the `prepared` matches since
  // `preparedSinceMs`.
  readonly readHistory: (sessionID: string, preparedSinceMs: number) => Promise<PushHistory>;

  // Writes the check, its matches and the cursor at `check.source.to` in one transaction. Returns the
  // matches as written: `already-pushed` as `guard` says, or for a version the session wrote since
  // its last start, or ever with no start. A check with no source moves no cursor.
  readonly commitCheck: (check: LoggedCheck, guard: CommitGuard) => Promise<CommitResult>;

  // Turns the `prepared` matches of the check into `pushed`. Changes nothing for an unknown check.
  readonly markDelivered: (checkID: string) => Promise<void>;

  readonly markSessionStart: (sessionID: string, atMs: number) => Promise<void>;

  // Newest first.
  readonly readChecks: (query: PushListQuery) => Promise<LoggedCheck[]>;
}

export type TranscriptRead =
  | {
      readonly kind: 'read';

      // The agent's text, each message on its own, and the text of each tool input, apart from
      // mindbutter's own tools.
      readonly texts: readonly string[];

      // The byte range that the texts came from.
      readonly from: number;
      readonly to: number;

      // The file's size when it was read.
      readonly size: number;
    }
  | { readonly kind: 'missing' };

// A session's transcript file, in Claude Code's or Codex's format. Adapter: transcript-file.
export interface Transcript {
  // Reads from the byte offset `from` to the last complete line, at most 64 KiB: when more is
  // waiting, it reads the last 64 KiB and ends at the end of the file. With `to`, it reads that
  // range and never past it.
  readonly readAgentText: (path: string, from: number, to?: number) => Promise<TranscriptRead>;

  // The first message of the owner's that starts at or after the byte offset, within 64 KiB, or
  // null.
  readonly readOwnerMessage: (path: string, from: number) => Promise<string | null>;
}

export interface PushDeps {
  readonly store: PushStore;
  readonly transcript: Transcript;
  readonly workspace: Workspace;
  readonly clock: Pick<Clock, 'now'>;
  readonly newCheckID: () => string;
}

export interface CheckInput extends Place {
  // Null when the tool gave none: a prompt check then checks the owner's message alone.
  readonly transcriptPath: string | null;
  readonly moment: Moment;

  // The owner's message, on the 'prompt' moment.
  readonly prompt: string | null;
}

export interface CheckResult {
  readonly checkID: string;

  // The text to add to the agent's context, or null when there is nothing to push.
  readonly context: string | null;
  readonly pushed: readonly DecisionID[];
}

export interface ListInput {
  readonly sessionID?: string | undefined;
  readonly decisionID?: DecisionID | undefined;

  // ISO 8601.
  readonly since?: string | undefined;
  readonly matchedOnly?: boolean | undefined;

  // 1 to 500, 50 when left out.
  readonly limit?: number | undefined;
}

export interface PushCheck {
  readonly checkID: string;
  readonly at: string;
  readonly sessionID: string;
  readonly cwd: string;
  readonly moment: Moment;
  readonly source: TranscriptRange | null;
  readonly matches: readonly {
    readonly decisionID: DecisionID;
    readonly version: number;
    readonly phrase: string;

    // Up to 200 characters around the match, read from the transcript now.
    readonly excerpt: string | null;
    readonly outcome: Outcome;
  }[];
}

export interface Push {
  readonly check: (input: CheckInput) => Promise<CheckResult>;
  readonly delivered: (checkID: string) => Promise<void>;
  readonly sessionStarted: (sessionID: string) => Promise<void>;
  readonly list: (input: ListInput) => Promise<{ readonly checks: readonly PushCheck[] }>;
}
