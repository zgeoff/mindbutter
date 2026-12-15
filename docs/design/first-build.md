# First build

- **Decision records:** [0001](../decisions/0001-records-hold-only-the-owners-decisions.md),
  [0002](../decisions/0002-a-record-keeps-the-why-and-its-source.md),
  [0003](../decisions/0003-agents-write-records-in-their-own-words.md),
  [0004](../decisions/0004-a-record-counts-when-written.md),
  [0005](../decisions/0005-corrections-and-replacements-are-separate.md),
  [0006](../decisions/0006-where-a-decision-holds-is-a-fixed-ladder.md),
  [0007](../decisions/0007-agents-get-an-index-by-scope.md),
  [0008](../decisions/0008-storage-sits-behind-a-port.md)

When the owner makes a decision, the agent in the session records it with mindbutter. Each later
session, in Claude Code or Codex, starts with an index of the decisions that hold where it runs, and
gets the index again after each compaction. The first build is one local Bun app: an oRPC contract
served as a CLI and as a stdio MCP server, a `SessionStart` hook that prints the index, a SQLite
store behind a port, and search that ranks by keywords and by meaning.

## Shape

```mermaid
flowchart LR
  agent -->|"record, get, search"| mcp[MCP server]
  agent -->|"same procedures"| cli[CLI]
  hook[SessionStart hook] -->|"decisions.index"| router
  mcp --> router[decisions router]
  cli --> router
  router --> decisions[decisions module]
  decisions -->|"DecisionStore"| sqlite[store-sqlite]
  decisions -->|"Encoder"| encoder[encoder-onnx]
  sqlite --> db[(one database file)]
```

## Contracts

Record a decision:

```ts
const result = await client.decisions.record({
  title: 'Release notes name each change a user can see',
  decision: 'Every release note lists each change a user can see, in plain words, and leaves out refactors.',
  why: 'Users read the notes to decide whether to upgrade, and refactors told them nothing.',
  rejected: [{ option: 'generate notes from commit subjects', why: 'subjects are written for maintainers' }],
  holds: 'repo',
  replaces: [],
  cwd: '/home/ada/src/kite',
  sessionID: '6c1e0b9a-2f4d-4c8e-9a51-3d7b2e8f1c40',
  agent: 'claude-code',
  requestID: 'b2f0c6d1-8e3a-4f57-9c12-7a4e5d6b0f98',
});
// → { kind: 'recorded', decisionID: 'dec_7Hq2', version: 1 }
//   or { kind: 'no-repo', cwd: '/home/ada/notes' }
```

Correct it, retract it, read it, search, list and build the index:

```ts
await client.decisions.correct({
  decisionID: 'dec_7Hq2',
  version: 1, // the version the agent read
  changes: { holds: 'everywhere' },
  reason: 'The owner said this holds in every repo, not only kite.',
  cwd, sessionID, agent, requestID,
});
// → { kind: 'corrected', version: 2 }
//   or { kind: 'stale-version', current: 2 } or { kind: 'not-found' }

await client.decisions.retract({ decisionID: 'dec_7Hq2', version: 2, reason: 'An agent chose this; the owner never did.', cwd, sessionID, agent, requestID });
// → { kind: 'retracted', version: 3 }

await client.decisions.get({ decisionID: 'dec_7Hq2' });
// → { kind: 'found', decision: Decision } or { kind: 'not-found' }

await client.decisions.search({ query: 'release notes', cwd, sessionID });
// → { searchMode: 'hybrid', hits: [{ decisionID: 'dec_7Hq2', title: '…', holds: 'repo', holdsHere: true, state: 'current', snippet: '…' }] }
//   searchMode is 'keyword' when no encoder is wired, 'keyword-fallback' when it failed on this query

await client.decisions.list({ since: '2026-12-01T00:00:00Z' });
// → { decisions: DecisionSummary[] }, newest first

await client.decisions.index({ cwd, sessionID });
// → { text: 'mindbutter: the owner\'s decisions that hold here…', shown: 41, dropped: 0 }
```

The contract, with zod schemas in the real lib:

```ts
// contract lib. Every procedure has MCP tool metadata, so the MCP server and the CLI serve the same set.
type DecisionID = string; // 'dec_' and a random suffix, from the ID source
type Holds = 'session' | 'branch' | 'repo' | 'everywhere';

interface Caller {
  cwd: string; // absolute; mindbutter reads the repo and the branch here
  sessionID: string; // the agent's own session ID: the index header prints it
  agent: string; // the agent tool, such as 'claude-code' or 'codex'
}

interface DecisionFields {
  title: string; // one line, 1 to 100 characters; the index shows it
  decision: string; // what the owner chose, in the agent's words
  why: string; // the owner's reason
  rejected: { option: string; why: string }[]; // empty when the owner weighed no other option
  holds: Holds;
  replaces: DecisionID[]; // each decision this one replaces
}

type WriteInput = Caller & {
  requestID: string; // a fresh UUID per write; a repeat returns the first result and writes nothing
};

type RecordInput = DecisionFields & WriteInput;
type CorrectInput = WriteInput & {
  decisionID: DecisionID;
  version: number;
  changes: Partial<DecisionFields>; // at least one field
  reason: string;
};
type RetractInput = WriteInput & { decisionID: DecisionID; version: number; reason: string };

type WriteRefusal =
  | { kind: 'not-found'; decisionID: DecisionID } // also for an unknown ID in `replaces`
  | { kind: 'stale-version'; current: number }
  | { kind: 'no-repo'; cwd: string } // holds 'repo' or 'branch' outside a git repo
  | { kind: 'no-branch'; cwd: string } // holds 'branch' on a detached HEAD
  | { kind: 'replaces-cycle'; decisionIDs: DecisionID[] };

type State = 'current' | 'replaced' | 'retracted';

interface Decision {
  decisionID: DecisionID;
  state: State; // derived, never stored
  replacedBy: DecisionID[]; // current decisions whose `replaces` holds this one
  versions: DecisionVersion[]; // oldest first
}

interface DecisionSummary {
  decisionID: DecisionID;
  title: string; // from the latest version
  holds: Holds;
  where: DecisionVersion['where'];
  state: State;
  version: number; // the latest
  writtenAt: string; // of the latest version
}

interface DecisionVersion extends DecisionFields {
  version: number; // 1, 2, 3…
  change:
    | { kind: 'recorded' }
    | { kind: 'corrected'; reason: string }
    | { kind: 'retracted'; reason: string };
  where: { repo: string | null; branch: string | null; sessionID: string }; // copied from version 1
  source: Caller & { requestID: string; writtenAt: string }; // who wrote this version, and when
}
```

The store, a port in the decisions module:

```ts
// decisions module. Adapters: store-sqlite, and an in-memory fake for tests.
interface DecisionStore {
  // Appends a version in one transaction. Refuses when `version` isn't the latest plus one.
  appendVersion(version: StoredVersion): Promise<{ kind: 'appended' } | { kind: 'stale-version'; current: number }>;
  readDecision(decisionID: DecisionID): Promise<StoredDecision | null>;
  listLatest(filter: StoreFilter): Promise<StoredVersion[]>; // the latest version of each decision
  searchKeywords(query: string, limit: number): Promise<RankedID[]>; // FTS5 BM25, best first
  readVectors(): Promise<{ decisionID: DecisionID; vector: Int8Array }[]>; // latest versions only
  writeVector(decisionID: DecisionID, version: number, vector: Int8Array): Promise<void>;
}

type StoredVersion = DecisionVersion & { decisionID: DecisionID };
type StoredDecision = { versions: StoredVersion[]; replacedBy: DecisionID[] };
type StoreFilter = { since?: string; states?: State[] }; // the module filters by scope
type RankedID = { decisionID: DecisionID; snippet: string };
```

The encoder, a port in the decisions module, copied from nixie's:

```ts
// decisions module. Adapters: encoder-onnx (mdbr-leaf-ir, int8, on onnxruntime-node), and a fake.
interface Encoder {
  encode(text: string, as: 'query' | 'document'): Promise<Float32Array>; // L2-normalised
}
```

The repo reader, a port in the decisions module:

```ts
// decisions module. Adapters: workspace-git, which runs git, and a fake for tests.
interface Workspace {
  read(cwd: string): Promise<{ kind: 'repo'; repo: string; branch: string | null } | { kind: 'no-repo' }>;
  listBranches(cwd: string): Promise<string[]>; // local branches and those on `origin`
}
// repo: the `origin` remote as host/owner/name, such as 'github.com/acme/kite'; with no `origin`,
// the absolute path of the main worktree, so every worktree of one clone shares a repo.
```

The index the hook prints:

```text
mindbutter: the owner's decisions that hold here. This session's ID is 6c1e0b9a-2f4d-4c8e-9a51-3d7b2e8f1c40.
Before you ask the owner something or decide for them, check this list and search mindbutter.
Record each decision the owner makes with mindbutter_record.

Everywhere
- dec_9Kx1 Pin every dependency to an exact version
This repo (github.com/acme/kite)
- dec_7Hq2 Release notes name each change a user can see
This branch (retry-queue)
- dec_3Pm8 Retries back off from 1 second to 5 minutes
This session
(none)
```

The hook and the MCP server are commands of the CLI:

```sh
mindbutter hook session-start   # reads the hook's JSON on stdin, prints the index on stdout
mindbutter mcp                  # serves every procedure as an MCP tool over stdio
```

The database, as tables:

```text
decision_versions
  decision_id   text      -- with version, the primary key
  version       integer   -- starts at 1, no gaps
  change        text      -- 'recorded', 'corrected' or 'retracted'
  reason        text null -- set when change isn't 'recorded'
  title, decision, why     text
  rejected      text      -- JSON array of { option, why }
  holds         text
  replaces      text      -- JSON array of decision IDs
  repo, branch  text null
  session_id    text
  source_cwd, source_session_id, source_agent text
  written_at    integer   -- epoch milliseconds
  request_id    text      -- unique
decision_vectors
  decision_id, version     -- the version whose text was encoded; one row per decision
  vector        blob      -- 256 int8 numbers
decision_search            -- FTS5 over the latest version's title, decision, why and rejected options
```

## Constraints

- A version is never changed or deleted. `correct` and `retract` each append one version.
- `where` is set from the caller's `cwd` and `sessionID` on version 1, and every later version
  copies it.
- A correction that sets `holds` to `repo` or `branch` is refused as `no-repo` or `no-branch` when
  version 1's `where` has no repo or no branch.
- A decision's state is `retracted` when its latest change is `retracted`, `replaced` when a current
  decision lists it in `replaces`, and `current` otherwise.
- The index lists each current decision that holds here, and nothing else: `everywhere`; `repo`
  when its repo is the caller's; `branch` when its repo and branch are the caller's; `session` when
  its session ID is the caller's.
- When a branch decision's branch exists neither locally nor on `origin`, the index lists it on the
  repo rung with its branch name, until an agent corrects or retracts it. A squash merge that deletes
  the branch would otherwise drop the decision from every index.
- The index puts the rungs in the order everywhere, this repo, this branch, this session, with each
  rung's decisions newest first.
- The whole index, header included, is at most 10,000 characters, as JavaScript's `length` counts
  them. When it doesn't fit, mindbutter drops the oldest line of the rung with the most lines, and
  repeats until it fits. Each rung that lost lines ends with one line naming the count and the
  command that lists them.
- `index` returns within 500 ms with 10,000 decisions in the store.
- `record` refuses a title over 100 characters or with a line break, an empty `decision` or `why`,
  and an unknown ID in `replaces`. `correct` and `retract` refuse a version that isn't the latest.
- A `replaces` link that would make a decision replace itself, directly or through others, is
  refused as `replaces-cycle`.
- `mindbutter hook session-start` always exits 0. When it can't build the index, it prints one line
  that says mindbutter is unavailable and why, so the session starts anyway.
- The hook reads `session_id` and `cwd` from its stdin JSON. Claude Code and Codex both send them.
- The CLI fills `sessionID` from `CLAUDE_CODE_SESSION_ID` and `cwd` from the working directory when
  the caller leaves them out. Over MCP both are required.
- Each write runs in one SQLite transaction. The database runs in WAL mode with a 5-second busy
  timeout, so several sessions can write at once.
- Search covers every decision in the store, whatever its scope. Each hit says whether it holds at
  the caller's `cwd` and `sessionID`.
- Search returns at most 50 hits, 10 by default, current decisions only unless the caller asks for
  all states.
- Search ranks by FTS5 BM25 and by vector similarity, and merges the two rankings by reciprocal rank
  fusion with k = 60. It quotes each query word, so no word reads as FTS5 syntax.
- Search drops a vector match below a similarity of 0.3. It keeps every keyword match.
- When the encoder fails on a query, search ranks by keywords alone and says so in `searchMode`.
- A write that can't encode its text still records, with no vector. The next search encodes each
  decision whose latest version has no vector before it ranks.
- `index` and `mindbutter hook session-start` never load the encoder.
- A write whose `requestID` the store already holds returns the first write's result and writes
  nothing.
- The database lives at `$MINDBUTTER_DB`, or `mindbutter/mindbutter.db` under `$XDG_DATA_HOME`
  (default `~/.local/share`). mindbutter creates it and runs its migrations on first use.

## Decisions

- **Records hold only the owner's decisions,** each with its reason, rejected options, where it
  holds and its source. [0001](../decisions/0001-records-hold-only-the-owners-decisions.md),
  [0002](../decisions/0002-a-record-keeps-the-why-and-its-source.md)
- **Agents write records in their own words, and a record counts when written.**
  [0003](../decisions/0003-agents-write-records-in-their-own-words.md),
  [0004](../decisions/0004-a-record-counts-when-written.md)
- **A correction is a new version, and a replacement is a new decision with an explicit link.**
  [0005](../decisions/0005-corrections-and-replacements-are-separate.md)
- **Where a decision holds is session, branch, repo or everywhere, and records have no topic.**
  [0006](../decisions/0006-where-a-decision-holds-is-a-fixed-ladder.md)
- **Agents get a code-built index of the decisions in scope, and the 10,000-character limit wins.**
  [0007](../decisions/0007-agents-get-an-index-by-scope.md)
- **Storage sits behind a port, and agents write only through mindbutter.**
  [0008](../decisions/0008-storage-sits-behind-a-port.md)
- **The first build runs locally on SQLite, with oRPC serving the CLI and MCP.** The owner chose a
  thin local build on the standard stack before any pepys work.

## Designer's calls and assumptions

- **The packages follow the five-folder layout that the architecture skill sets for an app repo:** `apps/cli`, `libs/contract`,
  `modules/decisions`, `adapters/store-sqlite`, `adapters/encoder-onnx` and
  `adapters/workspace-git`. The placeholder `packages/cli` moves to
  `apps/cli`, and the build updates the repo structure in `AGENTS.md`. One package per folder keeps the SQLite and git code in the
  adapters, where a pepys adapter can later sit beside them.
- **The index header carries the session ID.** An MCP server that Claude Code starts gets no session
  ID, so the agent copies it from the header into each write. The header comes back after every
  compaction. Writing the ID to a file for the server to read would break with two sessions in one
  folder.
- **`retract` is its own procedure.** A record of an agent's own choice breaks
  [0001](../decisions/0001-records-hold-only-the-owners-decisions.md), and fixing it should keep its
  history. A correction can't say "this was never a decision", and deleting the row would lose the
  history.
- **`correct` and `retract` take the version the agent read.** Two sessions correcting one decision
  at once can't overwrite each other: the second gets `stale-version` and reads again.
- **A replacement link can be added by a correction.** An agent may forget the link, and the owner
  catches it later. The cycle check keeps the links a forest.
- **Vectors live in their own table, one per decision.** mindbutter keeps every version and deletes
  nothing, so a stored vector never outlives its text, and no process re-encodes the store at start.
  Search compares the query against every stored vector, which is fast at this size.
- **Every write carries a request ID.** An agent that retries a write after a timeout records the
  decision once. The ID also becomes the key of the fact a pepys adapter writes later.
- **The hook prints plain text on stdout.** Claude Code and Codex both add a `SessionStart` hook's
  stdout to the model's context, so one command serves both.
- **Assumes `session_id` stays the same across a compaction and a resume.** The session rung and
  the ID in the header rest on it. The builder compacts and resumes a session and compares the IDs
  the hook received. When they differ, the session rung matches on the first ID the transcript
  holds, and the PR says so.
- **Assumes the 10,000-character limit applies to each hook's output, not to all hooks together.**
  The repo's agent hooks also print at `SessionStart`. The builder runs both and checks that the
  index arrives whole. When the limit is shared, mindbutter's budget drops to 8,000 characters.
- **Assumes `@zgeoff/orpc-cli` runs on an in-process client.** It takes any
  `ContractRouterClient`, and its own tests use an HTTP link. The builder passes the client from
  oRPC's `createRouterClient` and runs one command. When that fails, the PR names the gap and files
  it in zgeoff/tools.
- **Assumes a cold CLI search loads the encoder in under 2 seconds.** nixie's figures come from a
  warm process. The builder times `mindbutter decisions search` from a cold start. When it's slower,
  the MCP server, which lives for the whole session, keeps the encoder loaded, and the PR gives the
  time.
- **Assumes Claude Code sets `CLAUDE_CODE_SESSION_ID` in the Bash tool's environment.** Its
  changelog says so from version 2.1.132. Before building on it, the builder runs
  `echo $CLAUDE_CODE_SESSION_ID` from a session. When it's empty, the CLI requires `--session-id`.
- **Assumes Codex's `SessionStart` hook sends `session_id` and `cwd` and adds stdout to the
  context.** Its hooks docs say so. The builder runs the hook once in Codex. When the context
  doesn't show the index, the first build serves Claude Code only, and the PR says why.

## Accepted risks

- **An agent records its own choice as the owner's decision.** The owner sees it in the index or a
  list, or an audit finds it, and an agent retracts it.
- **An agent copies a wrong session ID.** The record points an auditor at the wrong transcript. The
  auditor finds the right one from `writtenAt` and the repo, and an agent corrects the record.
- **The index drops old lines from a crowded rung.** The agent sees the count and the command that
  lists them, and search still finds them.

## Builder decides

- The names of internal functions, files and migrations.
- The format of the random part of a decision ID.
- The wording of the index header, the CLI's `--human` text and each error message.
- Each MCP tool's description, by the code-style skill's tool description rules. Each description
  of `mindbutter_record` says to record only a decision the owner made, with the owner's reason and
  the options they turned down, and never the agent's own choice.

## Out of scope

- Auditing. The owner runs it by hand, outside mindbutter.
- Sync between machines and the pepys adapter. Each machine has its own database until pepys holds
  the records.
- Search on each turn, as nixie's trigger push does. Agents search when they need to.
- Publishing to npm. The owner runs mindbutter from the clone, through `bun link`.
- Detecting questions in an agent's messages, and injecting decisions in the middle of a turn.

## Open questions

- **For the owner: does a record point at the owner's message, as
  [0002](../decisions/0002-a-record-keeps-the-why-and-its-source.md) asks?** An MCP call can't learn
  which message it answers, so this design records the session and the time of the write, and an
  auditor reads the transcript back from that time. A `PostToolUse` hook on `mindbutter_record`
  could stamp the transcript entry onto the record, at the cost of a second hook. Lean: add the
  hook, so the record meets 0002. Until then, the source is the session and the time.
- **For the owner: does search by meaning ship in the first build?** An agent searches in its own
  words, which rarely match the record's. On nixie's test questions, keyword search found the right
  item in the top 5 for 0.46 of the paraphrased questions, and merging it with search by meaning
  found more. The encoder and the ranking merge copy nixie's, but they need a 23 MB model download
  and a native runtime. Lean: ship it. Until then, the build includes it, and a store without the
  model searches by keywords and says so.
- **For the owner: does mindbutter run with no daemon?** The CLI and the MCP server each call the
  router in their own process, and SQLite's WAL mode lets them share the database. A local server,
  as in boxxy, would keep the encoder loaded, at the cost of a process to keep running. Lean: no
  daemon. Until then, there is none.
- **For the owner: when the index is too long, which lines go?** About 100 lines fit in 10,000
  characters, and one long session made 58 decisions. This design drops the oldest line of the
  largest rung until the index fits, and ends each cut rung with a count and a command. Dropping
  the oldest lines overall would keep a small, old `everywhere` rung whole. Lean: the largest rung
  first. Until then, the code does that.
- **For the owner: are the public names right?** The CLI is `mindbutter`, its commands are
  `mindbutter decisions <verb>`, the MCP tools are `mindbutter_<verb>`, and the procedures are
  `decisions.record`, `correct`, `retract`, `get`, `search`, `list` and `index`. Until then, the
  build uses these.
- **For the owner: when a branch's decisions outlive the branch, do they move to the repo rung?**
  Lean: yes, as Constraints says, until an agent corrects them.
- **For the owner: does the first build install through hand-written settings or a Claude Code
  plugin?** A plugin bundles the hook and the MCP server in one install, but serves only Claude
  Code. Lean: hand-written settings. Until then, the README gives the lines to add to Claude Code's
  and Codex's settings.
