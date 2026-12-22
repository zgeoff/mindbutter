# Store

- **Decision records:** [0002](../../decisions/0002-a-record-keeps-the-why-and-its-source.md),
  [0004](../../decisions/0004-a-record-counts-when-written.md),
  [0005](../../decisions/0005-corrections-and-replacements-are-separate.md),
  [0008](../../decisions/0008-storage-sits-behind-a-port.md)

The decisions module holds every rule about writing and reading decisions. It appends versions and
never edits one, works out each decision's state from the versions, and reaches SQLite and git
through two ports. Each write carries the start of the owner's message, and a `PostToolUse` hook
adds each MCP write's place in the transcript, so an auditor finds the message the decision came
from. Build this part first.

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
  // Runs `work` in one write transaction. SQLite takes the write lock with BEGIN IMMEDIATE before
  // `work` reads anything; the fake holds a lock.
  transact<T>(work: (tx: StoreTransaction) => Promise<T>): Promise<T>;
  // Runs `work` against one snapshot that no write landing meanwhile changes, and takes no lock, so a
  // read of one decision never pairs its versions with a state they never had.
  readSnapshot<T>(work: (snapshot: { readDecision: …; readLatest: … }) => Promise<T>): Promise<T>;
  readDecision(decisionID: DecisionID): Promise<StoredVersion[]>; // oldest first; empty when unknown
  readLatest(): Promise<LatestVersion[]>; // the highest-numbered version of every decision
  attachSource(decisionID: DecisionID, version: number, transcript: { path: string; toolUseID: string }): Promise<void>;
  // Every match among `decisionIDs`, best first, with no limit: the module filters and cuts.
  readKeywordMatches(query: string, decisionIDs: DecisionID[]): Promise<{ decisionID: DecisionID; snippet: string }[]>;
  readTexts(decisionIDs: DecisionID[]): Promise<{ decisionID: DecisionID; version: number; text: string }[]>; // latest versions
  readVectors(): Promise<{ decisionID: DecisionID; version: number; vectors: Int8Array[] }[]>; // one per chunk
  // Replaces the decision's vectors when `version` is its latest version; otherwise changes nothing.
  writeVectors(decisionID: DecisionID, version: number, vectors: Int8Array[]): Promise<void>;
}

interface StoreTransaction {
  readDecision(decisionID: DecisionID): Promise<StoredVersion[]>;
  readLatest(): Promise<LatestVersion[]>;
  readWrite(requestHash: string): Promise<Written | null>;
  appendVersion(version: StoredVersion, requestHash: string): Promise<void>;
}

type StoredVersion = Omit<DecisionVersion, 'transcript'> & { decisionID: DecisionID };
type LatestVersion = Omit<StoredVersion, 'decision' | 'why' | 'rejected'> & { recordedAt: string };
```

The repo reader, a port in the decisions module:

```ts
// decisions module. Adapters: workspace-git, which runs git, and a fake for tests.
interface Workspace {
  // 'no-repo' when git says cwd is not in a repo; throws when git itself fails.
  read(cwd: string): Promise<{ kind: 'repo'; repo: string; branch: string | null } | { kind: 'no-repo' }>;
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
  triggers      text      -- JSON array of phrases
  owner_words   text      -- the locator for the owner's message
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
  version. These two tables are the history, so no separate event table repeats them. The search
  tables are projections that mindbutter can rebuild from the latest versions.
- `record` sets `where` from `cwd` and `sessionID`, whatever `holds` says. A correction copies the
  latest `where` unless `changes.where` sets it, so a wrong session ID, repo or branch can be fixed.
  The writer's own place stays in each version's `writer`.
- `repo` is the `origin` remote's host, in lower case, and its full path, with any user, port and
  trailing `.git` taken off: `git@github.com:acme/kite.git` and `https://github.com/acme/kite` both
  give `github.com/acme/kite`. With no `origin`, it is the absolute path of the clone's git
  directory, as `git rev-parse --path-format=absolute --git-common-dir` prints it, so every worktree
  of a clone shares one.
- `record` refuses `holds` of `repo` or `branch` outside a git repo, and `branch` on a detached
  HEAD. `correct` refuses the same when the `where` it would write has no repo or no branch.
- A correction copies the latest version's fields and applies `changes`. A retraction copies them
  unchanged.
- State comes from the latest versions, in the decisions module: `retracted` when the latest change
  is a retraction; otherwise `replaced` when the latest version of a decision that isn't retracted
  lists it in `replaces`; otherwise `current`. A decision may replace one that is already replaced
  or retracted.
- A decision may replace only one that it covers: `everywhere` covers every decision; `repo` covers
  the same repo's repo, branch and session decisions; `branch` covers the same branch's branch and
  session decisions; `session` covers the same session's. `record` and `correct` refuse a link
  outside that as `REPLACES_WIDER`, so a replacement on one branch can't retire a decision that
  still holds on others. `correct` also refuses, the same way, to widen a decision that a decision
  which isn't retracted replaces, when the replacer doesn't cover the wider rung.
- `record` and `correct` refuse an unknown ID in `replaces`. `correct` refuses a link that would
  make a decision replace itself, directly or through others, checked over the latest links of
  every decision, retracted ones included. `record` can't close a cycle, because no link points at
  a new ID.
- Every check and the append run inside one `transact` call, so two sessions can't both pass a
  check that only one of them may pass. `transact` also holds an in-process lock, because the daemon
  gets overlapping calls on one connection.
- A write whose request hash the store already holds returns the first write's result and writes
  nothing. mindbutter checks the hash before every other check.
- `attachSource` for a version that already has a source changes nothing.
- The decisions module takes the clock and the ID source from the composition root.
- The database runs in WAL mode, and the daemon opens it with a 5-second busy timeout. The daemon is
  its only writer, and the hook's fallback reads it alongside with a shorter timeout.
- The database lives at `$MINDBUTTER_DB`, or `mindbutter/mindbutter.db` under `$XDG_DATA_HOME`
  (default `~/.local/share`). The daemon creates it and runs its migrations when it starts. The
  hook's fallback never creates or migrates it, and prints an empty index when the file is missing.
- One contract suite runs against the in-memory fake and store-sqlite.
- One function in the decisions module, `rungAt`, gives the rung a decision shows on at a place, or
  none when it doesn't hold there. The index, `list` with a place, and
  search's `holdsHere` all call it.
- A version whose `transcript` is null shows that no hook attached a source. `get` returns it that
  way, so an auditor sees which records rest on `ownerWords` and the time alone.
- `services/server` holds the daemon's composition root, `startServer`, which builds every adapter
  and returns a handle with `stop()`. The hook's fallback in `apps/cli` builds only store-sqlite and
  workspace-git, read only. The allowed edges between packages are in `turbo.json`, and
  `bun run boundaries` checks them. Only store-sqlite imports Kysely and `bun:sqlite`, only
  workspace-git runs git, and only encoder-onnx imports the model runtime, each enforced by an
  import-zones rule.
- Row types are generated from the migrations, and a test fails when they are stale.
- Triggers refuse every `UPDATE`, every `DELETE` and every replacing insert on `decision_versions`
  and `version_sources`, on any connection, so no later code can rewrite the history.

## Designer's calls and assumptions

- **Each write carries `ownerWords`, and a `PostToolUse` hook adds the tool call's place.**
  [0002](../../decisions/0002-a-record-keeps-the-why-and-its-source.md) asks for the message a
  decision came from, and no tool call can learn it. `ownerWords` is the start of the owner's
  message, copied as written, so an auditor finds the message in the session's transcript even when
  the agent records it turns later. It locates the message and proves nothing, so it doesn't break
  [0003](../../decisions/0003-agents-write-records-in-their-own-words.md). The hook,
  `mindbutter hook post-tool-use`, matches mindbutter's MCP write tools and calls `attachSource`
  with the transcript path and the tool use ID. A write through the CLI, or from a tool with no such
  hook, has `ownerWords`, the session and the time.
- **The store takes the write lock before it reads.** `@zgeoff/kysely-bun-sqlite` starts a
  deferred transaction, in which two processes can both read before one fails to write. The adapter
  runs `BEGIN IMMEDIATE` on the connection it holds for the transaction, and runs the migrations
  under the same lock, so two first uses don't both migrate.
- **Assumes Claude Code's `PostToolUse` input carries `transcript_path`, `tool_use_id` and the MCP
  tool's result.** Its hooks docs list the first two for every hook. The builder records one
  decision and checks that the hook finds the decision ID and version in the result. When it can't,
  the builder leaves the hook out, records rest on `ownerWords`, and the builder says so in the PR.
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
