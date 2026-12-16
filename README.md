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

Search by meaning needs the model: run `bun run models` once to download it, about 23 MB, into
`$MINDBUTTER_MODEL_DIR` or under `$XDG_DATA_HOME`, with each file checked against its pinned
SHA-256. The daemon loads it at start. Without it, the daemon logs why, and search ranks by keywords
alone, with `searchMode` set to `keyword` in each result.

The daemon listens on `$MINDBUTTER_PORT` (default 4917) and keeps its database at `$MINDBUTTER_DB`,
or under `$XDG_DATA_HOME`, and the database path must be absolute. Set the same variables where the
hooks run when you change either. When a hook sends no `transcript_path`, as Codex may, the write
keeps no transcript link, the prompt hook checks the owner's message alone, and the tool hook checks
nothing.

Each hook answers within 1 second and always exits 0. When it can't answer, it pushes nothing and
appends one line to `mindbutter/hook.log` under `$XDG_STATE_HOME` (default `~/.local/state`).

### Claude Code

Add the hooks to `~/.claude/settings.json`. `SessionStart` runs on a new session, a resume, a clear
and a compaction. `UserPromptSubmit` checks the owner's message, and `PostToolUse` and
`PostToolUseFailure` check the agent's text after each tool call, so neither has a matcher.
`PostToolUse` also attaches each mindbutter write's place in the transcript:

```json
{
  "hooks": {
    "SessionStart": [
      {
        "hooks": [{ "type": "command", "command": "mindbutter hook session-start", "timeout": 5 }]
      }
    ],
    "UserPromptSubmit": [
      {
        "hooks": [
          { "type": "command", "command": "mindbutter hook user-prompt-submit", "timeout": 5 }
        ]
      }
    ],
    "PostToolUse": [
      {
        "hooks": [{ "type": "command", "command": "mindbutter hook post-tool-use", "timeout": 5 }]
      }
    ],
    "PostToolUseFailure": [
      {
        "hooks": [{ "type": "command", "command": "mindbutter hook post-tool-use", "timeout": 5 }]
      }
    ]
  }
}
```

Register the MCP server under the name `mindbutter`, because the post-tool-use hook attaches a write
only for a tool named `mcp__mindbutter__` followed by the tool's name. Claude Code reads MCP servers
from `~/.claude.json`, not from `settings.json`, so this command writes the entry there:

```sh
claude mcp add --transport http --scope user mindbutter http://127.0.0.1:4917/mcp
```

### Codex

Add the hooks and the MCP server to `~/.codex/config.toml`. `additionalContextLimit` lifts Codex's
default cut of a hook's added context, about 2,500 tokens, to 4,000 tokens:

```toml
[features]
hooks = true

[[hooks.SessionStart]]

[[hooks.SessionStart.hooks]]
type = "command"
command = "mindbutter hook session-start"
additionalContextLimit = 4000
timeout = 5

[[hooks.UserPromptSubmit]]

[[hooks.UserPromptSubmit.hooks]]
type = "command"
command = "mindbutter hook user-prompt-submit"
timeout = 5

[[hooks.PostToolUse]]

[[hooks.PostToolUse.hooks]]
type = "command"
command = "mindbutter hook post-tool-use"
timeout = 5

[mcp_servers.mindbutter]
url = "http://127.0.0.1:4917/mcp"
```

Codex has no `PostToolUseFailure` event: it runs `PostToolUse` after a failed command too. Codex
runs a hook only after you trust it: open `/hooks` in Codex and trust the three hooks once.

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
