<div align="center">
  <h1>mindbutter</h1>

  <p>
    <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
  </p>

  <p>
    <a href="./docs/README.md">Documentation</a>
  </p>
</div>

**mindbutter** is an early project to remember the decisions you sign off and get them to every
coding agent that needs them. It has a placeholder CLI and no product code yet.

## Quick start

```sh
bun install
bun packages/cli/src/cli.ts --help
```

## Checks

- `bun run typecheck` and `bun run lint` are the local checks.
- CI runs `bun run deadcode`, `bun run format:check`, `bun run lint:full`, `bun run typecheck` and
  `bun run test`, and also checks commit messages and the PR title.
- `bun run format` writes the formatting.

## Layout

- `packages/` holds the `@mindbutter/*` workspace packages.
- `scripts/` holds the repo tooling.
- `docs/` holds the documentation.

## Documentation

The [docs index](./docs/README.md) lists every doc.
