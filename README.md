<div align="center">
  <h1>mindbutter</h1>

  <p>
    <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
  </p>

  <p>
    <a href="./docs/README.md">Documentation</a>
  </p>
</div>

**mindbutter** is an early project to remember the decisions you make and get them to every coding
agent that needs them. Its store holds small decisions made inside a piece of work and broad ones
that hold everywhere. It keeps decisions only, and leaves out the permissions you grant agents. It
has the decisions module, which records, corrects, retracts and reads decisions, with a SQLite store
and a git workspace reader behind it. A local daemon serves the decisions over RPC and MCP, and the
CLI calls it.

## Quick start

```sh
bun install
bun apps/cli/src/main.ts serve &
bun apps/cli/src/main.ts decisions list --human
```

## Checks

- `bun run typecheck` and `bun run lint` are the local checks.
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
