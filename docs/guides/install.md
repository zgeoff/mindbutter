# Install the hooks and the MCP server

Follow the [installation steps](../../README.md#installation) to put `mindbutter` on your PATH. Keep
`mindbutter serve` running. Add the hooks and the MCP server to [Claude Code](#claude-code),
[Codex](#codex) or both.

## Claude Code

1. Add the hooks to `~/.claude/settings.json`. `SessionStart` runs on a new session, a resume, a
   clear and a compaction. `UserPromptSubmit` checks the owner's message, and `PostToolUse` and
   `PostToolUseFailure` check the agent's text after each tool call, so neither has a matcher.
   `PostToolUse` also attaches each mindbutter write's place in the transcript.

   ```json
   {
     "hooks": {
       "SessionStart": [
         {
           "hooks": [
             { "type": "command", "command": "mindbutter hook session-start", "timeout": 5 }
           ]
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
           "hooks": [
             { "type": "command", "command": "mindbutter hook post-tool-use", "timeout": 5 }
           ]
         }
       ],
       "PostToolUseFailure": [
         {
           "hooks": [
             { "type": "command", "command": "mindbutter hook post-tool-use", "timeout": 5 }
           ]
         }
       ]
     }
   }
   ```

2. Register the MCP server as `mindbutter` in `~/.claude.json`. The post-tool-use hook links a write
   to the transcript only when the tool name starts with `mcp__mindbutter__`.

   ```sh
   claude mcp add --transport http --scope user mindbutter http://127.0.0.1:4917/mcp
   ```

## Codex

1. Add the settings below to `~/.codex/config.toml`.
2. Open `/hooks` in Codex and trust the three hooks so Codex can run them.

Codex runs `PostToolUse` after a failed command too. With `additionalContextLimit` set to 4,000,
Codex can include up to 4,000 tokens from the session-start hook.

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

## Check the hooks

1. Ask your agent to record a repo decision with a distinctive trigger phrase.
2. Start a fresh session in the same repo. Leave the trigger phrase out of your first prompt. Ask
   your agent to quote the decision title from its session-start list without calling any tools.
3. Use the trigger phrase in your next prompt.
4. Run `mindbutter pushes list --human`. Look for your phrase and `pushed` under the prompt for that
   session.

If the server is down, the session-start hook tries to read the list from SQLite. Keep the server
running for searches, writes and reminders.

If your agent sends no `transcript_path`, mindbutter checks only your prompt, skips the text after
tool calls and saves no transcript link with a write.

If a hook times out or fails, check `mindbutter/hook.log` under `$XDG_STATE_HOME` (default
`~/.local/state`).

## Change the server settings

- To use a port other than 4917, set `MINDBUTTER_PORT` for the server, hooks and CLI. Update the MCP
  URL to match.
- To store decisions outside `$XDG_DATA_HOME` (default `~/.local/share`), set `MINDBUTTER_DB` to the
  same absolute SQLite file path for the server and hooks.

## Search by meaning

For keyword search alone, skip `bun run models`. To search by meaning, run it once from the repo
root and restart the server.

The script downloads about 23 MB under `$XDG_DATA_HOME` and verifies each file against its SHA-256
checksum. To use another folder, set `MINDBUTTER_MODEL_DIR` for both the script and the server. If
the server can't load the model, it logs the reason and searches by keyword.
