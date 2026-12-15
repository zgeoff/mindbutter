# 0007: Agents get an index of the decisions in scope

- Date: 2026-12-15
- Decided by: the owner
- Status: decided

## Decision

When a session starts, and again after each compaction, the agent gets an index with one line per
decision that holds there, on each rung of
[the ladder in 0006](./0006-where-a-decision-holds-is-a-fixed-ladder.md): everywhere, this repo,
this branch and this session. Code builds the index, and keeps it under 10,000 characters. That
limit wins over one line per decision. How the index shortens when the decisions in scope don't fit
is left to the design. The agent reads a full record from mindbutter when it needs one, and
mindbutter asks the agent, through its guidance, to look before the agent decides or asks.

## Why

- An agent that has forgotten a decision doesn't know to search for it, so search alone misses the
  decisions that matter most.
- In nixie, the owner's assistant, injecting past messages by similarity on every turn had a
  precision of 0.03 (measured 2026-11).
- Claude Code moves `SessionStart` hook output over 10,000 characters to a file, leaves a preview of
  up to 2,000 characters, and doesn't ask the model to read the file (checked 2026-12). A tool that
  injected whole records sent a 2.2 MB briefing at 2,649 memories, and Claude Code truncated it.
- In Claude Code, a model rewrite once wiped the memory index.

## Rejected alternatives

| Option                          | Why not                                           |
| ------------------------------- | ------------------------------------------------- |
| search only                     | an agent doesn't search for what it has forgotten |
| inject full records             | breaks the size limit as the store grows          |
| a similarity push on every turn | mostly noise                                      |
| a model writes the index        | a bad rewrite loses the index                     |
