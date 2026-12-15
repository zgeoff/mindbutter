# Index

- **Decision records:** [0006](../../decisions/0006-where-a-decision-holds-is-a-fixed-ladder.md),
  [0007](../../decisions/0007-agents-get-an-index-by-scope.md)

When a session starts, and after each compaction, the `SessionStart` hook prints a line for each
current decision that holds where the session runs, as many as fit in the 10,000 characters that
Claude Code adds to the context. Code builds the text from the store. Build this part after the
store and the contract.

## Shape

```mermaid
flowchart LR
  agent[Claude Code or Codex] -->|"stdin: session_id, cwd"| hook[mindbutter hook session-start]
  hook -->|"decisions.index"| module[decisions module]
  module --> store[DecisionStore.readLatest]
  module --> git[Workspace]
  hook -->|"stdout: the index"| agent
```

## Contracts

The index, for a session on a branch of a repo:

```text
mindbutter: the owner's decisions that hold here. This session's ID is 6c1e0b9a-2f4d-4c8e-9a51-3d7b2e8f1c40.
Before you ask the owner something or decide for them, check this list and search mindbutter.
Record each decision the owner makes with mindbutter_record.

Everywhere
- dec_9Kx1 Pin every dependency to an exact version
- 14 more: mindbutter decisions list --holds everywhere --session-id 6c1e0b9a-2f4d-4c8e-9a51-3d7b2e8f1c40
This repo (github.com/acme/kite)
- dec_7Hq2 Release notes name each change a user can see
- dec_5Rt4 Queue jobs never block a request (branch payment-retries, gone)
This branch (retry-queue)
- dec_3Pm8 Retries back off from 1 second to 5 minutes
This session
(none)
```

## Constraints

- The index lists each current decision for which `holdsAt` says it holds at the caller's place:
  `everywhere`; `repo` when its repo is the caller's; `branch` when its repo and branch are the
  caller's; `session` when its session ID is the caller's.
- When a branch decision's branch is in neither local refs nor `origin`'s, the index lists it on the
  repo rung, with its branch name and "gone", until an agent corrects or retracts it. A squash
  merge that deletes the branch would otherwise drop the decision from every index. When
  `listBranches` returns `null`, every branch counts as present.
- A line for a gone branch's decision drops before any other line when the index is too long.
- Outside a git repo, the index leaves out the repo and branch rungs. On a detached HEAD, it leaves
  out the branch rung.
- The rungs come in the order everywhere, this repo, this branch, this session. Each rung lists its
  decisions newest first by the time they were recorded, with ties broken by decision ID. A
  correction doesn't make a decision newer.
- The whole index, header and count lines included, is at most 10,000 characters, as JavaScript's
  `length` counts them. When it doesn't fit, mindbutter drops the oldest line of the rung with the
  most decision lines, the earlier rung on a tie, and repeats until it fits.
- A rung that lost lines ends with one count line, naming how many and the `list` command that
  shows them, with the rung and the session ID, run from the session's folder. A rung that lost every line prints only its count line. An empty rung prints
  `(none)`.
- `shown` and `dropped` count decision lines, wherever they sit.
- The index reads the store and git, and never loads the encoder.
- `index` returns within 500 ms with 10,000 decisions in the store.
- `mindbutter hook session-start` reads `session_id` and `cwd` from its stdin JSON and prints the
  index as `hookSpecificOutput.additionalContext` JSON on stdout, which Claude Code and Codex both
  add to the context.
- Codex cuts a hook's added context at about 2,500 tokens unless the handler sets
  `additionalContextLimit`, so the README's Codex settings set it to 4,000.
- `mindbutter hook session-start` always exits 0. When it can't build the index, it prints one line
  that says mindbutter is unavailable and why, so the session starts anyway.

## Designer's calls and assumptions

- **The index drops gone-branch lines first, then from the largest rung.**
  [0007](../../decisions/0007-agents-get-an-index-by-scope.md) leaves this to the design. Every
  rung keeps some lines, and the newest decisions in each stay visible. Dropping the oldest lines
  overall would empty a small, old rung first.
- **A branch decision whose branch is gone moves to the repo rung, marked "gone".** A squash merge
  deletes the branch, and the decision would otherwise leave every index without anyone noticing.
  Keeping it on its rung until an agent widens it would lose it in that case. A clone that never
  fetched the branch also shows it as gone, which the mark makes plain.
- **The hook prints `additionalContext` JSON.** Both tools read it, and only that form takes
  Codex's `additionalContextLimit`.
- **Assumes a 10,000-character index fits Codex's limit of 4,000 tokens.** English prose runs about
  4 characters a token. The builder fills an index to 10,000 characters and checks in Codex that it
  arrives whole. When it doesn't, the Codex settings raise the limit.

## Accepted risks

- **The index drops old lines from a crowded rung.** The agent sees the count and the command that
  lists them, and search still finds them.

## Builder decides

- The wording of the header and the count line, with the budget as a parameter.
