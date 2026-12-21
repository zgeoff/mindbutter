<div align="center">
  <h1>mindbutter</h1>

  <p>
    <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
  </p>

  <p>
    <a href="./docs/README.md">Documentation</a> •
    <a href="#installation">Installation</a> •
    <a href="#features">Features</a>
  </p>
</div>

You told Claude why you're not using that dumb library for the 9th time. Now Codex has just
suggested it again. Ugh.

**mindbutter** remembers your decisions so you don't have to keep making them.

```text
You      We're not using left-pad. I'm pretty confident
         we can handle padding a string ourselves.

Claude   Fair enough. I've recorded that for this repo.

                      ... three weeks later ...

You      Hey Codex, can you pad these invoice numbers?

Codex    I'll use padStart(). You've previously ruled out
         left-pad for this repo.
```

## How it works

Make decisions as you normally would. Your agent writes them down, along with why you made them and
what you ruled out.

When you start a session, your agent gets an index of the decisions that apply where it's working.
As you work, mindbutter listens for phrases that might warrant a gentle reminder.

Your decisions live in a SQLite database on your machine.

## Installation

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
change it, run `(cd apps/cli && bun link)` in place of `bun run install:bin`.

Leave the server running. Then [connect Claude Code or Codex](./docs/guides/install.md). Or both.
That's kind of the point.

## Features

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
