# 0008: Storage sits behind a port, with pepys as its long-term home

- Date: 2026-12-15
- Decided by: the owner
- Status: decided

## Decision

mindbutter keeps records behind a storage port. The first adapter is local SQLite. The long-term
home is [pepys](https://github.com/zgeoff/pepys), the owner's data hub. pepys keeps every version as
it happened, and mindbutter works out what is current and what gets injected. Agents write through
mindbutter, never to pepys directly.

## Why

- pepys is meant to hold all of the owner's data, so decisions belong there. If pepys can't hold
  them, fix pepys.
- A layer between agents and pepys checks a record's shape, keeps corrections, and holds the
  guidance on how to record, in one place.
- With a local adapter first, the owner can try capture for real before pepys work starts.

## Rejected alternatives

| Option                              | Why not                                               |
| ----------------------------------- | ----------------------------------------------------- |
| a separate store for decisions only | splits the owner's data from the hub meant to hold it |
| agents write to pepys directly      | no single place checks records or holds the guidance  |
| build on pepys from the start       | slows the first trial of capture                      |
