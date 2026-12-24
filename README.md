<div align="center">
  <h1>mindbutter</h1>

  <p>
    <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
  </p>

  <p>
    <a href="./docs/README.md">Documentation</a> •
    <a href="./docs/guides/session-memory.md">Install the mod</a>
  </p>
</div>

**mindbutter** hands Claude Code back what you typed, after each compaction.

You told Claude to keep the old parser. Forty minutes and one compaction later, it asks whether it
should delete the old parser.

```text
You      Keep the old parser. Add the new one beside it.

                      ... the conversation compacts ...

         Handed back all 24 messages

Claude   I'll add the new parser beside the old one.
```

## How it works

mindbutter is a Claude Code mod. After a compaction, the agent gets Claude Code's summary, then what
you typed earlier in the session. A message over 2,000 characters loses its middle, and a list over
80,000 characters drops the messages least likely to matter. A short reply that settles something
gets a line on what you agreed to. For a rule to outlast the session, put it in a skill or an
AGENTS.md.

To write those lines, the mod sends each short reply, with the end of the agent message before it,
to Claude through your session's own login. For a list over the limit, it sends all your messages to
Claude the same way, to find where you changed your mind. If you
[set a key command](./docs/guides/session-memory.md#score-a-long-list), it also sends each message
to Jev, a small decision model on OpenRouter, with zero data retention. It holds back any message
that a secret scan flags. `bun run report` shows what each compaction handed back and what it cost.

## The decision store

mindbutter also holds a store that carries decisions between sessions, with a command line, a server
and hooks. The store is on its way out, and the mod replaces it.

### Installation

You'll need [Bun](https://bun.sh/) on Linux x64. From the repo root, run these commands. Skip
`bun run models` if you only need keyword search.

```sh
bun install
bun run install:bin
bun run models
mindbutter serve
```

`bun run install:bin` builds mindbutter as one binary and copies it to `mindbutter/app` under
`$XDG_DATA_HOME` (default `~/.local/share`). It links `mindbutter` in Bun's bin folder to that copy.
Run it again after you pull, then restart the server. To run mindbutter from the source while you
change it, run `(cd apps/cli && bun link)` instead of `bun run install:bin`.

Leave the server running. Then [connect Claude Code or Codex](./docs/guides/install.md), or both.

### Features

- **[Selective memory](./docs/decisions/0006-where-a-decision-holds-is-a-fixed-ladder.md).** Some
  decisions are for this session. Some are for this branch, this repo or everything you ever work
  on.
- **[Reminders](./docs/guides/install.md#check-the-hooks).** Your agent doesn't have to remember to
  check what you've decided.
- **[Search](./docs/guides/install.md#search-by-meaning).** Find decisions by keyword or meaning,
  even when you can't remember how you worded them.
- **[Corrections](./docs/decisions/0005-corrections-and-replacements-are-separate.md).** Sometimes
  your agent gets the wrong end of the stick.
- **[Change your mind](./docs/decisions/0005-corrections-and-replacements-are-separate.md).**
  Sometimes you do. Keep the history either way.

## Documentation

Read the [docs](./docs/README.md) for the design and the decisions behind mindbutter.
