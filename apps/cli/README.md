**@mindbutter/cli** is the mindbutter command line. It calls the daemon, and prints JSON, or
readable text with `--human`.

```sh
mindbutter serve &
mindbutter decisions list --human
```

Each `decisions` command comes from the contract, and `mindbutter hook post-tool-use` attaches the
transcript place of an MCP write. `bun run render` at the repo root writes `cli.json`, the snapshot
of the commands, and a test fails when it is stale. The design is in
[Contract](../../docs/design/first-build/contract.md).
