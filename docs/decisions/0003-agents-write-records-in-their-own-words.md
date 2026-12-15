# 0003: Agents write records in their own words

- Date: 2026-12-01
- Decided by: the owner
- Status: decided

## Decision

The agent that records a decision writes it in plain prose. A record needs no quote of the owner's
typed words, because the owner's authority comes from having made the decision.

## Why

- When the owner's reply is "option 1", the decision is the agent's framing plus the owner's pick,
  and a quote of the reply holds almost nothing.
- A paraphrase can drift. mindbutter's recording guidance tells agents how to paraphrase, and each
  record links back to its source, as [0002](./0002-a-record-keeps-the-why-and-its-source.md)
  requires, so an auditor can check the paraphrase.

## Rejected alternatives

| Option                                         | Why not                                                    |
| ---------------------------------------------- | ---------------------------------------------------------- |
| a record must quote the owner's typed words    | the quote of a short reply carries no decision             |
| a record must be checked against a quote first | a reply like "option 1" means nothing without the question |
