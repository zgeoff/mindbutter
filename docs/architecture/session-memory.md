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
  list -->|after the summary| conversation[conversation]
```

The [guide](../guides/session-memory.md) covers loading the mod, what leaves the machine and the
report.

## The list

The list is built fresh, so an earlier list is removed both from what the summarizer reads and from
what it returns. That keeps one list in a conversation, and keeps the summary from retelling it.

A preparatory compaction, which Claude Code may run ahead of time, gets no list. The compaction that
uses its summary runs the mod again and builds the list then, with the messages typed in between.

A very long message keeps only its start and end. A long list drops its oldest messages, and its
opening sentence then says that it holds only some of them. A subagent's compaction is left alone,
because the messages in it are not the user's.

## Lines for short replies

A short reply such as "yes" means nothing without the agent's question, which the summary may not
keep. A model writes one line on what such a reply settled. Each answer is saved under the message's
ID, "nothing" included, so a line is never rewritten from an earlier line, and a saved answer is
never asked for again. Two compactions that run at once can both ask about one reply, and within one
process the first answer saved stands. A reply the model's answer misses is left unsaved and asked
again.

## Failure

Every failure leaves the compaction with its summary. A failed step loses only what it would have
added, so the compaction gets the list without its lines, or no list. The log records each
compaction's start before the summary is made and its result afterwards, so a crash shows as a start
with no result.

Neither the log nor an error record holds message text, saved lines or file contents, because the
log exists to be read and passed around. An error is recorded as a code or name from a fixed list,
or as unknown, since any other string from it can quote a file.
