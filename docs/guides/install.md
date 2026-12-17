# Install the hooks and the MCP server

Follow the [quick start](../../README.md#quick-start) to put `mindbutter` on your PATH. Keep
`mindbutter serve` running. Add the hooks and the MCP server to [Claude Code](#claude-code),
[Codex](#codex) or both.

## Claude Code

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
only for a tool named `mcp__mindbutter__` followed by the tool's name. Run this command to add the
server to `~/.claude.json`.

```sh
claude mcp add --transport http --scope user mindbutter http://127.0.0.1:4917/mcp
```

## Codex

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

## Check the hooks

Start a session and ask your agent which decisions apply here. The session-start hook reads the list
directly from SQLite if the server is down. Keep the server running for searches, writes and
reminders.

Run `mindbutter pushes list` to see which phrases matched, newest first. If your agent sends no
`transcript_path`, mindbutter checks only your prompt, skips the text after tool calls and saves no
transcript link with a write.

If a hook times out or fails, check `mindbutter/hook.log` under `$XDG_STATE_HOME` (default
`~/.local/state`).

## Change the server settings

To change the port or database, set `MINDBUTTER_PORT` or `MINDBUTTER_DB` for both the server and the
hooks. Use an absolute path for the SQLite file. By default, mindbutter listens on port 4917 and
stores decisions under `$XDG_DATA_HOME`. If you change the port, update the MCP URL too.

## Search by meaning

You can skip `bun run models` for keyword search. To search by meaning, run it once from the repo
root and restart the server. Bun downloads about 23 MB to `$MINDBUTTER_MODEL_DIR` or under
`$XDG_DATA_HOME`. The download script verifies each file against its SHA-256 checksum. If the server
can't load the model, it logs the reason and searches by keyword.
