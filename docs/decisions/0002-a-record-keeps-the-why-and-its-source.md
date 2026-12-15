# 0002: A record keeps the reason, the rejected options and its source

- Date: 2026-12-02
- Decided by: the owner
- Status: decided

## Decision

Each record holds the decision, why the owner made it, the options the owner turned down, where the
decision holds, and a link to the session and message it came from.

## Why

- In one session, an agent reopened a decision that kept only its outcome, and the owner spent
  about 40 minutes rebuilding the argument (measured 2026-12).
- Agents get a decision only where it holds, as the owner decided in
  [0007](./0007-agents-get-an-index-by-scope.md).
- With the link, an auditor checks the record against the agent's framing and the owner's reply.
  When the reply is one word, such as "ok", the reply alone proves little.

## Rejected alternatives

| Option                      | Why not                                                     |
| --------------------------- | ----------------------------------------------------------- |
| the outcome only            | a later agent can't tell why, so it may reopen the question |
| no link back to the session | an auditor has no direct path from a record to its source   |
