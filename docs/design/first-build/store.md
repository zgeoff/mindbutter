# Store

- **Decision records:** [0004](../../decisions/0004-a-record-counts-when-written.md),
  [0005](../../decisions/0005-corrections-and-replacements-are-separate.md),
  [0008](../../decisions/0008-storage-sits-behind-a-port.md)

The decisions module holds every rule about writing and reading decisions. It appends versions and
never edits one, works out each decision's state from the versions, and reaches SQLite and git
through two ports.

## Shape

```mermaid
flowchart LR
  procedures[record, correct, retract] --> module[decisions module]
  module -->|"DecisionStore.transact"| sqlite[store-sqlite]
  module -->|"Workspace.read"| git[workspace-git]
  sqlite --> db[(one database file)]
```

## Contracts

The store, a port in the decisions module:

```ts
// decisions module. Adapters: store-sqlite, and an in-memory fake for tests.
interface DecisionStore {
  // Runs `work` in one write transaction. SQLite runs it as BEGIN IMMEDIATE; the fake holds a lock.
  transact<T>(work: (tx: StoreTransaction) => Promise<T>): Promise<T>;
  readDecision(decisionID: DecisionID): Promise<StoredVersion[]>; // oldest first; empty when unknown
  readLatest(): Promise<LatestVersion[]>; // the latest version of every decision
}

interface StoreTransaction {
  readDecision(decisionID: DecisionID): Promise<StoredVersion[]>;
  readLatest(): Promise<LatestVersion[]>;
  readRequest(requestID: string): Promise<{ requestHash: string; written: Written } | null>;
  appendVersion(version: StoredVersion, requestHash: string): Promise<void>;
}

type StoredVersion = DecisionVersion & { decisionID: DecisionID; where: Decision['where'] };
// LatestVersion: StoredVersion without decision, why and rejected, plus version 1's writtenAt.
```

The repo reader, a port in the decisions module:

```ts
// decisions module. Adapters: workspace-git, which runs git, and a fake for tests.
interface Workspace {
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
  request_id    text      -- unique
  request_hash  text      -- SHA-256 of the write's input, without requestID
  written_at    integer   -- epoch milliseconds
```

## Constraints

- A version is never changed or deleted. `record` writes version 1, and `correct` and `retract`
  each append one version.
- `record` sets `where` from `cwd` and `sessionID`, whatever `holds` says, and every later version
  copies it. `repo` is the `origin` remote as host/owner/name, such as `github.com/acme/kite`, or
  with no `origin`, the absolute path of the main worktree, so every worktree of a clone shares one.
- `record` refuses `holds` of `repo` or `branch` as `no-repo` outside a git repo, and `branch` as
  `no-branch` on a detached HEAD. A correction to `repo` or `branch` is refused the same way when
  `where` has no repo or no branch.
- A correction copies the latest version's fields and applies `changes`. A retraction copies them
  unchanged.
- `correct` and `retract` refuse a `version` that isn't the latest as `stale-version`. `retract`
  refuses a decision whose latest change is a retraction as `already-retracted`.
- A correction of a retracted decision makes it current again. It is how an agent undoes a
  retraction, with the reason the owner gave.
- State comes from the latest versions, in the decisions module: `retracted` when the latest change
  is a retraction; otherwise `replaced` when the latest version of a decision that isn't retracted
  lists it in `replaces`; otherwise `current`. A decision may replace one that is already replaced
  or retracted.
- Every check and the append run inside one `transact` call, so two sessions can't both pass a
  check that only one of them may pass.
- `record` refuses an unknown ID in `replaces` as `not-found`. A `replaces` link that would make a
  decision replace itself, directly or through others, is refused as `replaces-cycle`, checked over
  the latest versions' links.
- A write whose `requestID` the store holds, with the same request hash, returns the first write's
  result and writes nothing. With a different hash, it is refused as `request-id-reused`. A refused
  write stores nothing, so a retry of it is judged again.
- The decisions module takes the clock and the ID source from the composition root.
- The database runs in WAL mode with a 5-second busy timeout, so several sessions can write at once.
- The database lives at `$MINDBUTTER_DB`, or `mindbutter/mindbutter.db` under `$XDG_DATA_HOME`
  (default `~/.local/share`). mindbutter creates it and runs its migrations on first use.
- `listBranches` reads only local refs and `origin`'s remote-tracking refs. It never fetches.
- One contract suite runs against the in-memory fake and store-sqlite.

## Designer's calls and assumptions

- **`retract` is its own procedure.** A record of an agent's own choice breaks
  [0001](../../decisions/0001-records-hold-only-the-owners-decisions.md), and fixing it keeps its
  history. Deleting the row would lose that history.
- **`correct` and `retract` take the version the agent read.** Two sessions correcting one decision
  at once can't overwrite each other. The second gets `stale-version` and reads again.
- **A correction can add a replacement link.** An agent may forget the link, and the owner catches
  it later.
- **A replacement that is retracted stops replacing.** A retracted record was never the owner's
  decision, so what it replaced still holds.
- **The store hands over the latest versions, and the module works out state.** One rule in one
  place serves both adapters, and reading 10,000 short rows stays inside the index's time budget.
- **Every write carries a request ID.** An agent that retries a write after a timeout records the
  decision once. The ID also becomes the key of the fact that a pepys adapter writes later.

## Builder decides

- The schema of the migrations beyond the columns above, and their indexes.
- How the module walks the replacement links.
