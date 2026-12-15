# 0002: A record keeps the reason, the rejected options and its source

- Date: 2026-12-02
- Decided by: the owner
- Status: decided

## Decision

Each record holds the decision, why the owner made it, the options the owner turned down, where the
decision holds, and a link to the session and message it came from.

## Why

- When only the outcome survived, a later agent reopened the question and the owner had to rebuild
  the argument. One such reopen took about 40 minutes (measured 2026-12).
- Agents get a decision only where it holds, as
  [0006](./0006-where-a-decision-holds-is-a-fixed-ladder.md) sets out.
- With the link, an auditor reads the agent's framing and the owner's reply together. An owner's
  reply is often one word, such as "ok", so the reply alone proves little.

## Rejected alternatives

| Option                      | Why not                                                  |
| --------------------------- | -------------------------------------------------------- |
| the outcome only            | a later agent can't tell why, so it reopens the question |
| no link back to the session | an auditor can't check a record against what happened    |
