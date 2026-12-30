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

mindbutter is a Claude Code mod that you [install](./docs/guides/session-memory.md#load-the-mod)
from a clone of this repo. After a compaction, the agent gets Claude Code's summary, then what you
typed earlier in the session. A message over 2,000 characters loses its middle. A short reply that
settles something gets a line on what you agreed to. For a rule to outlast the session, put it in a
skill or an AGENTS.md.

A list over 80,000 characters drops the messages least likely to matter. The mod hands back your
changes of mind first, then fills half of the space left with your newest messages. The rest goes to
your newest messages too, unless you
[set a key command](./docs/guides/session-memory.md#score-a-long-list). Then it goes to the messages
scored highest by Jev, a small decision model on OpenRouter.

To write the lines on short replies, the mod sends each short reply, with the end of the agent
message before it, to Claude through your session's own login. For a list over the limit, it sends
Claude all your messages the same way, to find where you changed your mind. With a key command set,
it also sends them to Jev, with zero data retention, and holds back from Jev any that a secret scan
flags. `bun run report` shows what the mod cost, and
[with a session ID](./docs/guides/session-memory.md#look-up-what-it-did), what each compaction
handed back.

## Documentation

Read the [docs](./docs/README.md) to see how mindbutter works.
