# 0001: Records hold only the owner's decisions

- Date: 2026-12-01
- Decided by: the owner
- Status: decided

## Decision

A record holds a decision that the owner made: the owner picked an option, said no, set a direction,
or corrected an agent's work. An agent's own choice is not a record, even when it sits in a design
the owner approved. Permissions the owner grants are not records either.

## Why

- Agents bring the owner questions that the owner has already answered. The store exists to stop
  that. Only the owner's own decisions should bind a later agent.
- In an earlier notes tool that agents wrote freely, agents recorded their own guesses and later
  read them back as agreed. In an audit of one session's notes, 15 of 30 rows stretched what the
  owner said, and 3 said the opposite (measured 2026-12).
- Permissions live in the agent's own settings, and an agent that asks for one again costs the owner
  one answer. A lost decision reopens a design.

## Rejected alternatives

| Option                                       | Why not                                                         |
| -------------------------------------------- | --------------------------------------------------------------- |
| agents' design choices bind later agents too | an agent's choice carries no authority and invites more guesses |
| a store of permissions as well as decisions  | permissions are cheap to lose and would crowd out the decisions |
