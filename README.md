<div align="center">
  <h1>mindbutter</h1>

  <p>
    <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
  </p>

  <p>
    <a href="./docs/README.md">Documentation</a> •
    <a href="#quick-start">Quick start</a> •
    <a href="./docs/guides/install.md">Connect Claude Code or Codex</a>
  </p>
</div>

**mindbutter** remembers your decisions across Claude Code and Codex sessions on the same machine.

```text
You → Claude Code     In this repo, keep postal codes as strings.
                      We lost the leading zero in 02139 on the last import.

You → Codex           Add a postal code column to the customer export.
      Codex           I'll use a string and check that 02139 survives the export.
```

When Claude Code records your decision, it saves your reason and the alternatives you ruled out.
Start Codex in the same repo and it gets an index of decisions that apply there. Codex can look up
why you chose strings, even if you never mention the import again.

## Quick start

1. From the repo root, install the CLI with [Bun](https://bun.sh/) and start the local server. For
   [search by meaning](./docs/guides/install.md#search-by-meaning), run `bun run models` before
   `mindbutter serve`.

   ```sh
   bun install
   (cd apps/cli && bun link)
   mindbutter serve
   ```

2. Leave the server running. In another terminal, check what you've recorded.

   ```sh
   mindbutter decisions list --human
   ```

   On a fresh install you'll see `No decisions.`

3. [Connect Claude Code or Codex](./docs/guides/install.md). Tell your agent what you chose for this
   repo and why. Ask it to record the decision.
4. Start a fresh session in the same repo. Ask why you made that choice.

## Features

- **[Scope](./docs/decisions/0006-where-a-decision-holds-is-a-fixed-ladder.md).** Keep a decision in
  one session, apply it to a branch or repo, or use it everywhere.
- **[Reminders](./docs/guides/install.md#check-the-hooks).** When a phrase like “postal code” comes
  up, mindbutter can remind your agent mid-session.
- **[History](./docs/decisions/0005-corrections-and-replacements-are-separate.md).** Correct an
  agent's account of what you said or replace a decision when you change your mind. You can still
  read the original.

## Checks

CI runs `bun run deadcode`, `bun run format:check`, `bun run lint:full`, `bun run typecheck` and
`bun run test`. It checks commit messages and the pull request title and description.

## Layout

- Work on the [CLI](./apps/cli/) in `apps/` and the [server](./services/server/) in `services/`.
- Change how agents [record decisions](./modules/decisions/) and [get reminders](./modules/push/) in
  `modules/`.
- Find the integrations with SQLite, Git, transcripts and the search model in `adapters/`.
- Check the [shared contract](./libs/contract/) in `libs/` before changing the API.
- Look in `scripts/` for repo tools and `docs/` for guides and design notes.

## Documentation

See the [docs index](./docs/README.md) for setup instructions and the decisions behind mindbutter.
