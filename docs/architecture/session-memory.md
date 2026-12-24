# Session memory

A compaction replaces the conversation with a summary, and a summary rewords what the user said or
drops it. Session memory puts the user's own messages back after the summary, so the agent acts on
what the user settled without asking again. The list is read from the session's transcript at each
compaction, never from an earlier list. So the words are not reworded from one compaction to the
next, and the memory ends with its session.

```mermaid
flowchart LR
  transcript[transcript] -->|typed messages| list[list]
  replies[short replies] -->|one line each| list
  changes[changes of mind] -->|first into a cut list| list
  scores[scores] -->|rank the rest of a cut list| list
  list -->|after the summary| conversation[conversation]
```

The [guide](../guides/session-memory.md) covers loading the mod, what leaves the machine and the
report.

## The list

The list is built fresh, so an earlier list is removed both from what the summarizer reads and from
what it returns. That keeps one list in a conversation, and keeps the summary from retelling it.

A preparatory compaction, which Claude Code may run ahead of time, gets no list. The compaction that
uses its summary runs the mod again and builds the list then, with the messages typed in between.

A very long message keeps only its start and end. A list over the size limit is cut to the messages
most likely to matter, and its opening sentence then says that it holds only some of them. A
subagent's compaction is left alone, because the messages in it are not the user's.

## A list over the limit

An old message can still hold while many newer ones are finished, so age alone is a poor guide to
what to drop. Two models judge the messages, and neither writes a word of the list: each only says
which of the user's messages go in. A list that fits asks neither.

- Claude Opus reads the whole list and names, by number, the messages where the user changed their
  mind. A change of mind takes both messages to understand, and they can be far apart, so this model
  has to see everything at once.
- Jev, a small decision model, scores each message by itself for how likely it is to matter later.

The messages in a change of mind go in first, the old one beside the new. The newest messages then
take half of what is left, because the work in hand depends on them. The rest go in by score. A
message that doesn't fit is passed over, so a shorter one can use the space. The chosen messages go
back into the order they were typed in.

Both answers are saved by message ID, and what Opus says about a change is never saved. A
preparatory compaction asks for them ahead of time, so the compaction that needs them is quick. A
score stands for the whole session. An answer on changes of mind covers only the messages Opus had
read, so it goes stale once enough new ones are typed, and Opus reads the list again.

## What may reach Jev

Jev runs at another company, so these rules hold for every request to it:

- The request accepts only a provider that keeps nothing and collects nothing.
- gitleaks first scans the text as it would be sent, and the longer text it was shortened from,
  because a cut can go through a secret. A message it flags is never sent. The scan ignores any
  gitleaks config or ignore file of the repo the session is in, and any comment in a message that
  would silence it. When the scan fails, or its report can't be matched to the messages, nothing is
  sent.
- The key comes from a command the user sets, and lives in memory for one compaction. The mod never
  writes the key, the command or the command's output to a log, an error record, a notice or a file
  of its own. With no command set, Jev is off.

## Lines for short replies

A short reply such as "yes" means nothing without the agent's question, which the summary may not
keep. A model writes one line on what such a reply settled. Each answer is saved under the message's
ID, "nothing" included, so a line is never rewritten from an earlier line, and a saved answer is
never asked for again. Two compactions that run at once can both ask about one reply, and within one
process the first answer saved stands. A reply the model's answer misses is left unsaved and asked
again.

## Failure

Every failure leaves the compaction with its summary. A failed step loses only what it would have
added, so the compaction gets the list without its lines, or no list. Without Opus, a cut list has
no changes of mind to put in first. A message with no score ranks after every scored one, newest
first, so without Jev the newest messages fill the space. The log records each compaction's start
before the summary is made and its result afterwards, so a crash shows as a start with no result.

Neither the log nor an error record holds message text, saved lines or file contents, because the
log exists to be read and passed around. For a cut list, the log says which step let each message in
or left it out. An error is recorded as a code or name from a fixed list, or as unknown, since any
other string from it can quote a file.
