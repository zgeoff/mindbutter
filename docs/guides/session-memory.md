# Install the session memory mod

Load the mod to have Claude Code hand back what you typed after each compaction. You need Claude
Code 2.1.357 or later, and a clone of this repo. The mod needs no build, server or API key. To see
how the mod builds what it hands back, read [Session memory](../architecture/session-memory.md).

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

## What leaves your machine

A reply of 80 characters or fewer, such as "yep", goes to Claude Sonnet with the last 2,000
characters of the agent message before it. The request uses your session's own login. A reply with a
saved answer is not asked about again in that session. The list of your messages goes into the
conversation, so later requests carry it.

## Look up what it did

The mod keeps one folder per session under `~/.local/state/mindbutter/sessions/`, or under
`$XDG_STATE_HOME` when you set it. The log holds counts, message IDs and costs, and no message text.
The saved lines on short replies are in `lines.json` beside it.

From your clone, run one of these. Add `--human` for a table in place of JSON.

- `bun run report` shows the cost by session, model and job, and the compactions that never
  finished. The `carried-list` job is the estimated cost of reading the list from the cache on each
  later request.
- `bun run report --session <session_id>` shows everything the log holds on each compaction of a
  session.
- `bun run report --message <message_id>` shows each compaction since a message, and whether the
  agent had it. Take the message ID from the `--session` report.
