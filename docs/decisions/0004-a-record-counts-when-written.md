# 0004: A record counts as soon as it is written

- Date: 2026-12-02
- Decided by: the owner
- Status: decided

## Decision

A record is live the moment an agent writes it. Nothing waits for the owner's approval. The owner
can inspect the store at any time and correct a record, as
[0005](./0005-corrections-and-replacements-are-separate.md) sets out. Records are audited on a
schedule, outside mindbutter.

## Why

- One long session held 58 of the owner's decisions (measured 2026-12). An approval step would make
  the owner the bottleneck.
- No capture rule is perfect, so records need auditing whatever the gate. Correction and audit let
  the owner find and fix errors after capture, without the wait.

## Rejected alternatives

| Option                                  | Why not                                                                    |
| --------------------------------------- | -------------------------------------------------------------------------- |
| a record waits until the owner approves | one Cursor user reported that they stopped answering its prompts (2026-12) |
| a cap on records per session            | a new project may rightly record a lot                                     |
| records that fade when unused           | a faded record may be the one a later agent needed                         |
