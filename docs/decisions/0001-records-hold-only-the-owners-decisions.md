# 0001: Repo and everywhere records hold only the owner's decisions

- Date: 2026-12-01
- Updated: 2026-12-21
- Decided by: the owner
- Status: decided

## Decision

A record that holds on a repo or everywhere holds only a decision that the owner made: the owner
picked an option, said no, set a direction, or corrected an agent's work. An agent's own choice is
never such a record, even when it sits in a design the owner approved.

A repo or everywhere record holds a choice only when all three of these are true. The choice came
from the owner, it still matters to an agent doing other work once the task ends, and without it an
agent would ask again or choose otherwise. The owner's approval of an agent's plan, design or name
never passes, and neither does a permission, work to do or the state of a system.

A record that holds on a session is a scratchpad for a long task. It keeps approvals, plans and
permissions through a compaction, and ends with the session.
[0006](./0006-where-a-decision-holds-is-a-fixed-ladder.md) sets the places a record can hold.

## Why

- Agents bring the owner questions that the owner has already answered. The store exists to stop
  that. Only the owner's own decisions bind a later agent.
- In an earlier notes tool that agents wrote freely, agents recorded their own guesses and later
  read them back as agreed. In an audit of one session's notes, 15 of 30 rows stretched what the
  owner said, and 3 said the opposite (measured 2026-12).
- A repo or everywhere record reaches every later agent there unasked, and the owner can't check
  each one. In a sample of 35 repo and everywhere records, the owner judged 25 to be approvals, permissions, work, system
  state or passing remarks (measured 2026-12).

## Rejected alternatives

| Option                                                      | Why not                                                                         |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------- |
| agents' design choices bind later agents too                | an agent's choice carries no authority and invites more guesses                 |
| every record holds only the owner's decisions, and no permissions (until 2026-12) | a long task loses its working choices and asks again for permissions after each compaction |
