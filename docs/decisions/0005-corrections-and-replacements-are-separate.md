# 0005: A correction and a replacement are separate acts

- Date: 2026-12-15
- Decided by: the owner
- Status: decided

## Decision

A correction fixes how a record states the same decision, and is a new version of that record. A
replacement is a new decision, written as a new record with an explicit link to the record it
replaces. The agent recording the new decision writes that link. The old record and every old
version stay readable. A replacement is never inferred afterwards, by a search or by a model.

## Why

- Corrections measure how well agents capture the owner's decisions. Replacements are the owner
  changing course. Mixed together, they can't be counted separately.
- Memory systems that infer replacements can retire true facts. In a hand check of Graphiti, 3 of 4
  retired facts were retired wrongly. Mem0's open-source library stopped letting its model choose
  updates and deletes, because overwrites erased information (surveyed 2026-12).

## Rejected alternatives

| Option                                      | Why not                                            |
| ------------------------------------------- | -------------------------------------------------- |
| overwrite a record without keeping versions | loses the history of what the owner decided        |
| a model infers what a new record replaces   | it can retire true decisions without anyone seeing |
