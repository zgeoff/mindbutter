# Store

- **Decision records:** [0002](../../decisions/0002-a-record-keeps-the-why-and-its-source.md),
  [0004](../../decisions/0004-a-record-counts-when-written.md),
  [0005](../../decisions/0005-corrections-and-replacements-are-separate.md),
  [0008](../../decisions/0008-storage-sits-behind-a-port.md)

The decisions module holds every rule about writing and reading decisions. It appends versions and
never edits one, works out each decision's state from the versions, and reaches SQLite and git
through two ports. A `PostToolUse` hook adds each MCP write's place in the transcript, so an auditor
finds the owner's message just before it. Build this part first.

## Shape

```mermaid
flowchart LR
  procedures[record, correct, retract] --> module[decisions module]
  hook[PostToolUse hook] -->|"attachSource"| module
  module -->|"DecisionStore.transact"| sqlite[store-sqlite]
  module -->|"Workspace.read"| git[workspace-git]
  sqlite --> db[(one database file)]
```

## Contracts

The store, a port in the decisions module. The search methods serve [Search](./search.md):

```ts
// decisions module. Adapters: store-sqlite, and an in-memory fake for tests.
interface DecisionStore {
  // Runs `work` in one write transaction: BEGIN IMMEDIATE in SQLite, a lock in the fake.
  transact<T>(work: (tx: StoreTransaction) => Promise<T>): Promise<T>;
  readDecision(decisionID: DecisionID): Promise<StoredVersion[]>; // oldest first; empty when unknown
  readLatest(): Promise<LatestVersion[]>; // the highest-numbered version of every decision
  attachSource(decisionID: DecisionID, version: number, transcript: { path: string; toolUseID: string }): Promise<void>;
  searchKeywords(query: string, limit: number): Promise<{ decisionID: DecisionID; snippet: string }[]>; // best first
  readVectors(): Promise<{ decisionID: DecisionID; version: number; vector: Int8Array }[]>;
  writeVector(decisionID: DecisionID, version: number, vector: Int8Array): Promise<void>; // replaces the row
}

interface StoreTransaction {
  readDecision(decisionID: DecisionID): Promise<StoredVersion[]>;
  readLatest(): Promise<LatestVersion[]>;
  readWrite(requestHash: string): Promise<Written | null>;
  appendVersion(version: StoredVersion, requestHash: string): Promise<void>;
}

type StoredVersion = Omit<DecisionVersion, 'transcript'> & { decisionID: DecisionID; where: Decision['where'] };
type LatestVersion = Omit<StoredVersion, 'decision' | 'why' | 'rejected'> & { recordedAt: string };
```

The repo reader, a port in the decisions module:

```ts
// decisions module. Adapters: workspace-git, which runs git, and a fake for tests.
interface Workspace {
  // 'no-repo' when git says cwd is not in a repo; throws when git itself fails.
  read(cwd: string): Promise<{ kind: 'repo'; repo: string; branch: string | null } | { kind: 'no-repo' }>;
  listBranches(cwd: string): Promise<string[] | null>; // null when git fails
}
```

The tables:

```text
decision_versions
  decision_id, version     -- the primary key; versions start at 1, with no gaps
  change        text      -- 'recorded', 'corrected' or 'retracted'
  reason        text null -- set when change isn't 'recorded'
  title, decision, why, holds  text
  rejected      text      -- JSON array of { option, why }
  replaces      text      -- JSON array of decision IDs
  where_repo, where_branch text null
  where_session_id         text
  agent, cwd, session_id   text      -- the writer
  request_hash  text      -- unique; SHA-256 of the procedure name and its parsed input
  written_at    integer   -- epoch milliseconds
version_sources
  decision_id, version     -- the primary key
  transcript_path, tool_use_id  text
```

## Constraints

- A row of `decision_versions` is never changed or deleted. `record` writes version 1, and
  `correct` and `retract` each append one version. `version_sources` gains at most one row per
  version.
- `record` sets `where` from `cwd` and `sessionID`, whatever `holds` says, and every later version
  copies it.
- `repo` is the `origin` remote's host, in lower case, and its full path, with any user, port and
  trailing `.git` taken off: `git@github.com:acme/kite.git` and `https://github.com/acme/kite` both
  give `github.com/acme/kite`. With no `origin`, it is the absolute path of the main worktree, so
  every worktree of a clone shares one.
- `record` refuses `holds` of `repo` or `branch` outside a git repo, and `branch` on a detached HEAD.
  `correct` refuses the same when `where` has no repo or no branch.
- A correction copies the latest version's fields and applies `changes`. A retraction copies them
  unchanged.
- State comes from the latest versions, in the decisions module: `retracted` when the latest change
  is a retraction; otherwise `replaced` when the latest version of a decision that isn't retracted
  lists it in `replaces`; otherwise `current`. A decision may replace one that is already replaced
  or retracted.
- `record` and `correct` refuse an unknown ID in `replaces`. `correct` refuses a link that would
  make a decision replace itself, directly or through others, checked over the latest links of
  every decision, retracted ones included. `record` can't close a cycle, because no link points at
  a new ID.
- Every check and the append run inside one `transact` call, so two sessions can't both pass a
  check that only one of them may pass. `transact` also holds an in-process lock, because the MCP
  server can get overlapping calls on one connection.
- A write whose request hash the store already holds returns the first write's result and writes
  nothing. The check runs before every other check.
- `attachSource` for a version that already has a source changes nothing.
- The decisions module takes the clock and the ID source from the composition root.
- The database runs in WAL mode with a 5-second busy timeout, so several sessions can write at once.
- The database lives at `$MINDBUTTER_DB`, or `mindbutter/mindbutter.db` under `$XDG_DATA_HOME`
  (default `~/.local/share`). mindbutter creates it and runs its migrations on first use.
- `listBranches` reads only local refs and `origin`'s remote-tracking refs. It never fetches.
- One contract suite runs against the in-memory fake and store-sqlite.

## Designer's calls and assumptions

- **A `PostToolUse` hook points each MCP write at its place in the transcript.**
  [0002](../../decisions/0002-a-record-keeps-the-why-and-its-source.md) asks for the message a
  decision came from, and an MCP call can't learn it. The hook, `mindbutter hook post-tool-use`,
  matches mindbutter's write tools and calls `attachSource` with the transcript path and the tool
  use ID, and the auditor reads back from that tool call to the owner's message. A write through
  the CLI, or from a tool with no such hook, keeps the session and the time.
- **Assumes Claude Code's `PostToolUse` input carries `transcript_path`, `tool_use_id` and the MCP
  tool's result.** Its hooks docs list the first two for every hook. The builder records one
  decision and checks that the hook finds the decision ID and version in the result. When it can't,
  the hook is left out, and the PR says so.
- **`retract` is its own procedure.** A record of an agent's own choice breaks
  [0001](../../decisions/0001-records-hold-only-the-owners-decisions.md), and fixing it keeps its
  history. Deleting the row would lose that history.
- **`correct` and `retract` take the version the agent read.** Two sessions correcting one decision
  at once can't overwrite each other. The second gets `STALE_VERSION` and reads again.
- **A correction can change the replacement links.** An agent may forget a link, and the owner
  catches it later.
- **A replacement that is retracted stops replacing.** A retracted record was never the owner's
  decision, so what it replaced still holds.
- **The store hands over the latest versions, and the module works out state.** One rule in one
  place serves both adapters, and reading 10,000 short rows stays inside the index's time budget.
- **A write's key is the hash of its input.** An agent that retries a write after a timeout records
  the decision once, and no agent has to invent an ID. The hash also becomes the key of the fact
  that a pepys adapter writes later.

## Accepted risks

- **The owner makes the same decision twice in one session, and the agent records it with the same
  words.** The second write returns the first record, which already holds the decision.

## Builder decides

- The migrations' indexes and the SQL beyond the columns above.
- How the module walks the replacement links.
