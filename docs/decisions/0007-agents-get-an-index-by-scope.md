# 0007: Agents get an index of the decisions in scope

- Date: 2026-12-15
- Decided by: the owner
- Status: decided

## Decision

When a session starts, and again after each compaction, the agent gets an index with one line per
decision that holds there, on each rung of
[the ladder in 0006](./0006-where-a-decision-holds-is-a-fixed-ladder.md): everywhere, this repo,
this branch and this session. Code builds the index and keeps it under 10,000 characters. When the agent needs a
full record, it reads one through mindbutter's CLI or MCP server. mindbutter's guidance asks the
agent to look before it decides or asks.

## Why

- An agent that has forgotten a decision doesn't know to search for it, so search alone misses the
  decisions that matter most.
- In an earlier assistant, picking by similarity on every turn injected mostly noise (measured
  2026-11). Choosing by where a decision holds avoids that.
- Claude Code moves hook output over 10,000 characters to a file it doesn't ask the model to read
  (checked 2026-12). A tool that injected whole records hit that limit at 2,649 memories.
- In one product, a model rewrite wiped the memory index.

## Rejected alternatives

| Option                          | Why not                                           |
| ------------------------------- | ------------------------------------------------- |
| search only                     | an agent doesn't search for what it has forgotten |
| inject full records             | breaks the size limit as the store grows          |
| a similarity push on every turn | mostly noise                                      |
| a model writes the index        | a bad rewrite loses the index                     |
