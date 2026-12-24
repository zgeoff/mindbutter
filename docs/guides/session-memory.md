# Install the session memory mod

Load the mod to have Claude Code hand back what you typed after each compaction. You need Claude
Code 2.1.357 or later, and a clone of this repo. The mod needs no build or server. It needs an API
key only for [scoring a long list](#score-a-long-list). To see how the mod builds what it hands
back, read [Session memory](../architecture/session-memory.md).

## Load the mod

1. To try it in one session, start Claude Code with the mod's folder. Replace `<repo>` with the path
   of your clone.

   ```sh
   claude --plugin-dir <repo>/mods/mindbutter
   ```

2. To load it in every session, add the folder to the `env` block of `~/.claude/settings.json`.
   Claude Code ignores this variable in a project's settings.

   ```json
   {
     "env": {
       "CLAUDE_CODE_PLUGIN_DIRS": "<repo>/mods/mindbutter"
     }
   }
   ```

3. In a session with the mod, type a message, then run `/compact`. Expect one dim line under the
   summary, such as `Handed back your 1 message`.

To turn the mod off, remove the flag or the variable.

## Score a long list

In a very long session your messages can pass 80,000 characters, and then only some of them come
back. The mod asks Claude Opus where you changed your mind, and hands those messages back first. To
also keep the older messages most likely to matter, let the mod score your messages with Jev, a
small decision model on [OpenRouter](https://openrouter.ai/). Scoring costs about one US cent per
thousand messages. Without it, the newest messages fill the rest of the space.

1. Install [gitleaks](https://github.com/gitleaks/gitleaks) 8.30 or later, and put it on your
   `PATH`. The mod uses it to keep any message with a secret in it from Jev, and scores nothing
   without it.
2. Store an OpenRouter API key where a command can print it, such as a password manager.
3. Add that command to `~/.claude/settings.json`. Write the command that prints the key, never the
   key itself.

   ```json
   {
     "pluginConfigs": {
       "mindbutter": {
         "options": { "jevKeyCommand": "<command_that_prints_the_key>" }
       }
     }
   }
   ```

The mod gives the command 10 seconds. When something fails, you see it in the line under the
summary, such as `Handed back 627 of 1,540 messages, without the scores`. To turn scoring off, empty
the option.

## What leaves your machine

A reply of 80 characters or fewer, such as "yep", goes to Claude Sonnet with the last 2,000
characters of the agent message before it. The request uses your session's own login. A reply with a
saved answer is not asked about again in that session. The list of your messages goes into the
conversation, so later requests carry it.

When your messages don't all fit in 80,000 characters, more is sent:

- All of them go to Claude Opus in one request, through your session's own login.
- When you set `jevKeyCommand`, each one goes to Jev through OpenRouter, in a request of its own,
  with the last 500 characters of the agent message before it and the line on what it settled. Each
  request asks for zero data retention. The mod runs gitleaks over the text first, and never sends
  Jev a message that gitleaks flags.

A message over 2,000 characters goes to Opus without its middle, and one over 1,500 goes to Jev
without its middle.

## Look up what it did

The mod keeps one folder per session under `~/.local/state/mindbutter/sessions/`, or under
`$XDG_STATE_HOME` when you set it. The log holds counts, message IDs and costs, and no message text.
The answers it saved are beside the log: the lines on short replies in `lines.json`, the IDs of the
messages where you changed your mind in `changes.json`, and the scores in `scores.json`.

From your clone, run one of these. Add `--human` for a table in place of JSON.

- `bun run report` shows the cost by session, model and job, and the compactions that never
  finished. The `carried-list` job is the estimated cost of reading the list from the cache on each
  later request. The `changes-of-mind` job is Claude Opus, and the `relevance` job is Jev, at the
  cost OpenRouter gave. When a row's `unpricedCalls` isn't 0, its `usd` leaves out those calls.
- `bun run report --session <session_id>` shows everything the log holds on each compaction of a
  session.
- `bun run report --message <message_id>` shows each compaction since a message, and whether the
  agent had it. For a cut list, it says which step let the message in or left it out. Take the
  message ID from the `--session` report.
