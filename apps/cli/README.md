**@mindbutter/cli** is the mindbutter command line. It calls the daemon, which `mindbutter serve`
starts, and prints what the daemon answers.

```sh
mindbutter serve &
mindbutter decisions list
```

Each `decisions` command and `mindbutter pushes list` comes from the contract.
`mindbutter hook post-tool-use` attaches to an MCP write its transcript path and tool-use ID.
`mindbutter hook session-start` prints the index of the decisions that hold where a session runs, as
`additionalContext` JSON. It always exits 0, and it answers within 500 ms: with the daemon down, it
reads the database file in its own process, read only, and prints an empty index when the file is
missing.

`mindbutter hook user-prompt-submit` and `mindbutter hook post-tool-use` also push the decisions
whose trigger phrases match the owner's message or the agent's new text, as `additionalContext`
JSON. Each hook answers within 1 second and always exits 0: when it can't answer, it pushes nothing,
prints `{}`, and appends one line to `mindbutter/hook.log` under `$XDG_STATE_HOME`. Register the MCP
server under the name `mindbutter`: the hook attaches a write only when the tool name is
`mcp__mindbutter__` followed by the tool, and skips the same tool under any other server name.
`bun run render` at the repo root writes `cli.json`, the snapshot of the commands, and a test fails
when it is stale. The design is in [Contract](../../docs/design/first-build/contract.md).
