# First build

- **Decision records:** [0001](../../decisions/0001-records-hold-only-the-owners-decisions.md),
  [0002](../../decisions/0002-a-record-keeps-the-why-and-its-source.md),
  [0003](../../decisions/0003-agents-write-records-in-their-own-words.md),
  [0004](../../decisions/0004-a-record-counts-when-written.md),
  [0005](../../decisions/0005-corrections-and-replacements-are-separate.md),
  [0006](../../decisions/0006-where-a-decision-holds-is-a-fixed-ladder.md),
  [0007](../../decisions/0007-agents-get-an-index-by-scope.md),
  [0008](../../decisions/0008-storage-sits-behind-a-port.md)

When the owner makes a decision, the agent in the session records it with mindbutter. Each later
session, in Claude Code or Codex, starts with an index of the decisions that hold where it runs, and
gets the index again after each compaction. The first build is one local daemon that serves an oRPC
contract over RPC and MCP, a CLI that calls the daemon, a `SessionStart` hook that prints the index,
a SQLite store behind a port, and search that ranks by keywords and by meaning.

Each decision holds on one rung of the ladder in
[0006](../../decisions/0006-where-a-decision-holds-is-a-fixed-ladder.md): this session, this branch,
this repo, or everywhere. Three of the owner's other projects come up in these docs. pepys is the
owner's data hub and the long-term home of the records. nixie is the owner's assistant, whose memory
index and search this design copies. boxxy is the owner's workflow engine, which serves its API from
a local server.

## Shape

```mermaid
flowchart LR
  agent -->|"MCP over HTTP"| server[mindbutter serve]
  agent -->|"Bash"| cli[mindbutter CLI]
  hook[SessionStart hook] -->|"mindbutter hook session-start"| cli
  cli -->|"RPC"| server
  server --> decisions[decisions module]
  decisions -->|"DecisionStore"| sqlite[store-sqlite]
  decisions -->|"Workspace"| git[workspace-git]
  decisions -->|"Encoder"| encoder[encoder-onnx]
  sqlite --> db[(one database file)]
```

| Doc                          | What it owns                                                          |
| ---------------------------- | --------------------------------------------------------------------- |
| [Store](./store.md)          | versions, state, writes, the `DecisionStore` and `Workspace` ports, the tables |
| [Contract](./contract.md)    | every procedure's input and result, and the CLI and MCP that serve them |
| [Index](./index.md)          | the index text, its budget, and the `SessionStart` hook               |
| [Search](./search.md)        | ranking by keywords and by meaning, and the `Encoder` port            |
| [Push](./push.md)            | matching trigger phrases as the owner speaks and the agent acts, and the push log |

The owner reads this README to check the approach and settle the open questions. The builder of each
part reads its doc. Build the parts in the table's order. In the store part, build the decisions
module and its adapters. In the contract part, make the contract lib and the daemon in
`services/server`, which wires each procedure to the module, and move the CLI from `packages/cli` to
`apps/cli`. The index and search parts read what the store writes. Run each check under Designer's
calls as soon as its part is built, before anything builds on it: each one can change what gets
built.

## Decisions

- **Records hold only the owner's decisions,** each with its reason, rejected options, where it
  holds and its source. [0001](../../decisions/0001-records-hold-only-the-owners-decisions.md),
  [0002](../../decisions/0002-a-record-keeps-the-why-and-its-source.md)
- **Agents write records in their own words, and a record counts when written.**
  [0003](../../decisions/0003-agents-write-records-in-their-own-words.md),
  [0004](../../decisions/0004-a-record-counts-when-written.md)
- **A correction is a new version, and a replacement is a new decision with an explicit link.**
  [0005](../../decisions/0005-corrections-and-replacements-are-separate.md)
- **Records have no topic.**
  [0006](../../decisions/0006-where-a-decision-holds-is-a-fixed-ladder.md)
- **Agents get a code-built index of the decisions in scope, and the 10,000-character limit wins.**
  [0007](../../decisions/0007-agents-get-an-index-by-scope.md)
- **Storage sits behind a port, and agents write only through mindbutter.**
  [0008](../../decisions/0008-storage-sits-behind-a-port.md)
- **The first build runs locally on SQLite, with one oRPC contract serving the CLI and MCP.** The
  owner chose a thin local build on the standard stack before any pepys work.
- **One local daemon serves every agent.** Ten agents, each starting its own MCP server and loading
  the model, would swamp the owner's machine. The daemon loads the model once and serves them all.
- **Decisions reach the agent mid-task through trigger phrases.** When the owner speaks and each
  time the agent acts, mindbutter matches the text against each decision's phrases and pushes what
  matches. No `Stop` hook blocks a turn. Every check is logged, so the owner can see what was
  pushed, when and why, and tune the phrases.
- **Search ranks by meaning as well as by keywords.** An agent searches in its own words, which
  rarely match the record's. On nixie's test questions, keyword search found the right item in the
  top 5 for 0.46 of the paraphrased questions, and merging it with search by meaning found more.

## Designer's calls and assumptions

- **The packages follow the five-folder layout that the architecture skill sets for an app repo:**
  `services/server`, `apps/cli`, `libs/contract`, `modules/decisions`, `adapters/store-sqlite`,
  `modules/push`, `adapters/workspace-git`, `adapters/encoder-onnx` and `adapters/transcript-file`.
  The placeholder `packages/cli` moves to `apps/cli`, and the build updates the repo structure in
  `AGENTS.md`. Each outside system stays in its adapter, where a pepys adapter can later sit beside
  SQLite.
- **The index header carries the session ID, and the agent copies it into each write.** An MCP
  server gets no session ID, and the header comes back after every
  compaction. Writing the ID to a file for the server to read would break with two sessions in one
  folder.
- **Assumes `session_id` stays the same across a compaction and a resume.** The session rung and the
  ID in the header rest on it. The builder compacts and resumes a session and compares the IDs the
  hook received. When they differ, the builder says so in the PR, and the owner decides how the
  session rung matches before the index part is built.
- **Assumes Claude Code sets `CLAUDE_CODE_SESSION_ID` in the Bash tool's environment.** Its
  changelog says so from version 2.1.132. The builder runs `echo $CLAUDE_CODE_SESSION_ID` from a
  session. When it's empty, the CLI requires `--session-id`.
- **Assumes Codex's `SessionStart` hook sends `session_id` and `cwd`, and adds the hook's
  `additionalContext` to the context.** Its hooks docs say so. The builder runs the hook once in
  Codex. When the context doesn't show the index, the first build serves Claude Code only, and the
  builder says why in the PR.
- **The builder uses the shared packages from zgeoff/tools wherever one fits.** The CLI is built on
  `@zgeoff/orpc-cli`, the database driver is `@zgeoff/kysely-bun-sqlite`, the `Clock` port and
  `systemClock` come from `@zgeoff/std`, and the system tests run `mindbutter serve` and both hooks
  as real processes through `@zgeoff/testing`. The import-zones rules come from
  `@zgeoff/oxlint-config`.
- **The build commits snapshots of the contract and the CLI.** A test fails when either is stale,
  as the architecture skill requires, so a change to a procedure shows in review.

## Accepted risks

- **An agent records its own choice as the owner's decision.** The owner sees it in the index or a
  list, or an audit finds it, and an agent retracts it.
- **The owner starts two messages with the same words, and a record made through the CLI points at
  both.** An auditor reads both and the write time, and finds which one made the decision.
- **Any process on the owner's machine can call the daemon.** It listens only on 127.0.0.1, with no
  login, on a machine only the owner uses, and refuses any request from a web page. A local process
  can read every decision, which the owner accepts because the decisions hold no secrets. A stray
  write shows in the index and in `list`, and an agent retracts it.
- **An agent copies a wrong session ID.** The record points an auditor at the wrong transcript. The
  auditor finds the right one from the write's time and repo, and an agent corrects the record.

## Builder decides

- The names of packages, internal functions, files and migrations.
- The format of the random part of a decision ID.
- The wording of the index header, the CLI's `--human` text and each error message.

## Out of scope

- Auditing. The owner runs it by hand, outside mindbutter.
- Sync between machines, and the pepys adapter. Each machine has its own database until pepys holds
  the records.
- A `Stop` hook that blocks a turn when the agent's question matches a decision. A false match
  would cost a round for little gain.
- Publishing to npm. The owner runs mindbutter from the clone, through `bun link`.

## Open questions

The owner settles these before the build starts. Each ends with what the design does until then.

- **For the owner: are the public names right?** The CLI is `mindbutter`, its commands are
  `mindbutter decisions <verb>`, the MCP tools are `mindbutter_<domain>_<verb>`, such as
  `mindbutter_decisions_record`, and the procedures are `decisions.record`, `correct`, `retract`,
  `get`, `search`, `list`, `index` and `pushes.list`, with `attachSource` and the push procedures
  the hooks call kept hidden. Until then, the build uses these.
- **For the owner: does the first build install through hand-written settings or a Claude Code
  plugin?** A plugin bundles the hook and the MCP server in one install, but serves only Claude
  Code. Lean: hand-written settings. Until then, the README gives the lines to add to Claude Code's
  and Codex's settings.
