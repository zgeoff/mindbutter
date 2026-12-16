# Install the hooks and the MCP server

Put `mindbutter` on your path and keep `mindbutter serve` running, as the
[README](../../README.md#install) says. Then add mindbutter to Claude Code or Codex by hand.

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
only for a tool named `mcp__mindbutter__` followed by the tool's name. Claude Code reads MCP servers
from `~/.claude.json`, not from `settings.json`, so this command writes the entry there:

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
