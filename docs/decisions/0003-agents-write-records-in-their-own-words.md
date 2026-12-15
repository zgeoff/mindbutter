# 0003: Agents write records in their own words

- Date: 2026-12-01
- Decided by: the owner
- Status: decided

## Decision

The agent that records a decision writes it in plain prose. A record needs no quote of the owner's
typed words, because the owner's authority comes from having made the decision.

## Why

- The owner writes fast and loosely. When their reply is "option 1", the decision is the agent's
  framing plus their pick, and a quote of their words holds almost nothing.
- A paraphrase can drift. mindbutter's recording tool ships with guidance on how to paraphrase, each
  record links back to its source as [0002](./0002-a-record-keeps-the-why-and-its-source.md)
  requires, and auditing catches the rest.

## Rejected alternatives

| Option                                         | Why not                                           |
| ---------------------------------------------- | ------------------------------------------------- |
| a record must quote the owner's typed words    | the quote of a short reply carries no decision    |
| a record must be checked against a quote first | it blocks most real decisions for the same reason |
