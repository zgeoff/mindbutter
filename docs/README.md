<div align="center">
  <h1>mindbutter documentation</h1>

  <p>How mindbutter is designed, built and run.</p>

  <p>
    <a href="../README.md">README</a> •
    <a href="../AGENTS.md">Agent Guidelines</a>
  </p>
</div>

## Architecture

- [Session memory](./architecture/session-memory.md): how the mod hands the user's messages back
  after a compaction.

## Guides

- [Install the session memory mod](./guides/session-memory.md): loading it, what leaves the machine
  and the report.
- [Install the hooks and the MCP server](./guides/install.md): the settings lines for Claude Code
  and Codex.

## Design

- [First build](./design/first-build/README.md): the local CLI, MCP server, hook and store, before
  they are built.

## Decisions

Each decision record in [`decisions/`](./decisions/) holds one choice the owner made, the options
the owner turned down, and why.

- [0001: Repo and everywhere records hold only the owner's decisions](./decisions/0001-records-hold-only-the-owners-decisions.md)
- [0002: A record keeps the reason, the rejected options and its source](./decisions/0002-a-record-keeps-the-why-and-its-source.md)
- [0003: Agents write records in their own words](./decisions/0003-agents-write-records-in-their-own-words.md)
- [0004: A record counts as soon as it is written](./decisions/0004-a-record-counts-when-written.md)
- [0005: A correction and a replacement are separate acts](./decisions/0005-corrections-and-replacements-are-separate.md)
- [0006: Where a decision holds is a fixed ladder](./decisions/0006-where-a-decision-holds-is-a-fixed-ladder.md)
- [0007: Agents get an index of the decisions in scope](./decisions/0007-agents-get-an-index-by-scope.md)
- [0008: Storage sits behind a port, with pepys as its long-term home](./decisions/0008-storage-sits-behind-a-port.md)
