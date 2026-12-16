**@mindbutter/cli** is the mindbutter command line. It calls the daemon, which `mindbutter serve`
starts, and prints what the daemon answers.

```sh
mindbutter serve &
mindbutter decisions list
```

Each `decisions` command comes from the contract, and `mindbutter hook post-tool-use` attaches to an
MCP write its transcript path and tool-use ID. Register the MCP server under the name `mindbutter`:
the hook attaches a write only when the tool name is `mcp__mindbutter__` followed by the tool, and
skips the same tool under any other server name. `bun run render` at the repo root writes
`cli.json`, the snapshot of the commands, and a test fails when it is stale. The design is in
[Contract](../../docs/design/first-build/contract.md).
