<div align="center">
  <h1>mindbutter</h1>

  <p>
    <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
  </p>

  <p>
    <a href="./docs/README.md">Documentation</a>
  </p>
</div>

**mindbutter** is an early project that remembers the decisions you make and gets them to every
coding agent that needs them. It stores small decisions made inside a piece of work and broad ones
that hold everywhere. It stores decisions only, not the permissions you grant agents. The decisions
module records, corrects, retracts and reads decisions, with a SQLite store and a git workspace
reader behind it. A local daemon serves the decisions over RPC and MCP, and the CLI calls it. A
`SessionStart` hook gives each session the index of the decisions that hold where it runs. When the
owner speaks or the agent acts, hooks match the new text against each decision's trigger phrases and
push a matching decision into the agent's context. `mindbutter pushes list` shows the checks, newest
first, 50 at a time by default.

## Quick start

```sh
bun install
bun run models
bun apps/cli/src/main.ts serve &
bun apps/cli/src/main.ts decisions list --human
```

## Install

Install by hand, with no plugin. Put the `mindbutter` command on your path with `bun link` in
`apps/cli`, and keep `mindbutter serve` running. With no daemon, the session-start hook reads the
database file itself and prints the index, and every other hook pushes nothing.

To search by meaning, run `bun run models` once. It downloads the model, about 23 MB, into
`$MINDBUTTER_MODEL_DIR` or under `$XDG_DATA_HOME`, and checks each file against its pinned SHA-256.
The daemon loads the model at start. Without the model, the daemon logs why, and search ranks by
keywords alone, with `searchMode` set to `keyword` in each result.

The daemon listens on `$MINDBUTTER_PORT` (default 4917) and keeps its database at `$MINDBUTTER_DB`,
or under `$XDG_DATA_HOME`, and the database path must be absolute. Set the same variables where the
hooks run when you change either. When a hook sends no `transcript_path`, as Codex may, the write
keeps no transcript link, the prompt hook checks the owner's message alone, and the tool hook checks
nothing.

Each hook answers within 1 second and always exits 0. When it can't answer, it pushes nothing and
appends one line to `mindbutter/hook.log` under `$XDG_STATE_HOME` (default `~/.local/state`).

Then add the hooks and the MCP server to Claude Code or Codex, as
[Install the hooks and the MCP server](./docs/guides/install.md) shows.

## Checks

- The pre-push hook runs the chex baseline, which includes typecheck, lint and the docs checks, so
  don't run them by hand first.
- CI runs `bun run deadcode`, `bun run format:check`, `bun run lint:full`, `bun run typecheck` and
  `bun run test`, and also checks commit messages and the PR title.
- `bun run format` writes the formatting.

## Layout

- `apps/`, `services/`, `modules/`, `adapters/` and `libs/` hold the `@mindbutter/*` workspace
  packages, as [AGENTS.md](./AGENTS.md) lays out.
- `scripts/` holds the repo tooling.
- `docs/` holds the documentation.

## Documentation

The [docs index](./docs/README.md) lists every doc.
