# Push

- **Decision records:** [0007](../../decisions/0007-agents-get-an-index-by-scope.md)

The index holds only what fits, and an agent mid-task rarely thinks to search. So when the owner
speaks, and each time the agent acts, mindbutter matches the new text against each decision's
trigger phrases and puts a matching decision in front of the agent. Every check goes in a log, so
the owner can see what was pushed, when and why, and tune the phrases. Build this part after the
index, on the store, contract and index parts as built.

## Shape

```mermaid
flowchart LR
  prompt[UserPromptSubmit hook] -->|"the owner's message"| server[mindbutter serve]
  tool[PostToolUse hook] -->|"session and transcript"| server
  server -->|"reads from the cursor"| transcript[(transcript)]
  server -->|"phrase match"| triggers[(trigger phrases)]
  server --> log[(push log)]
  server -->|"additionalContext"| agent
```

## Contracts

Each record gains its trigger phrases, as a field of `DecisionFields` in the contract. `record`
takes `[]` when the input leaves it out:

```ts
// contract lib, on DecisionFields
triggers: string[]; // 0 to 5 phrases, each one line of 1 to 60 characters
```

```ts
await client.decisions.record({ ...fields, triggers: ['release notes', 'changelog entry'], ...writer });
```

Both hooks call `pushes.check`. The daemon reads the transcript itself, from the cursor it keeps for
the session and transcript:

```ts
await client.pushes.check({
  sessionID: '6c1e0b9a-2f4d-4c8e-9a51-3d7b2e8f1c40',
  cwd: '/home/ada/src/kite',
  transcriptPath: '/home/ada/.claude/projects/kite/6c1e0b9a.jsonl',
  moment: 'tool', // or 'prompt'
  prompt: null, // the owner's message, on 'prompt'
});
// The agent wrote "I'll add a changelog entry for the retry change." since the last check.
// → { checkID: 'chk_2Fq8', context: 'mindbutter: a decision of the owner\'s bears on…', pushed: ['dec_7Hq2'] }
//   or { checkID: 'chk_2Fq9', context: null, pushed: [] }

await client.pushes.delivered({ checkID: 'chk_2Fq8' }); // after the hook prints the context
```

A push adds this text to the agent's context:

```text
mindbutter: a decision of the owner's bears on what you are doing. Follow it, or tell the owner why not.
- dec_7Hq2 Release notes name each change a user can see (matched "changelog entry")
  Every release note lists each change a user can see, in plain words, and leaves out refactors.
  Why: users read the notes to decide whether to upgrade.
```

Read the log with `pushes.list`:

```ts
await client.pushes.list({ sessionID: '6c1e0b9a-2f4d-4c8e-9a51-3d7b2e8f1c40', limit: 50 });
// → { checks: PushCheck[] }, newest first
```

```ts
// contract lib
interface PushListInput {
  sessionID?: string;
  decisionID?: DecisionID;
  since?: string; // ISO 8601
  matchedOnly?: boolean; // leave out checks with no match
  limit?: number; // 1 to 500, default 50
}

interface PushCheck {
  checkID: string;
  at: string; // ISO 8601, UTC
  sessionID: string;
  cwd: string;
  moment: 'prompt' | 'tool';
  source: { transcriptPath: string; from: number; to: number } | null; // the byte range checked
  matches: {
    decisionID: DecisionID;
    version: number;
    phrase: string; // the trigger phrase that matched
    excerpt: string | null; // up to 200 characters around the match, read from the transcript now
    outcome: 'prepared' | 'pushed' | 'already-pushed' | 'over-cap';
  }[]; // empty when nothing matched
}
```

The push module declares its own port, which store-sqlite implements on the same database file:

```ts
// push module
interface PushStore {
  // current decisions that `rungAt` places at `where`, each with its ID, version, the word count
  // of each phrase that matches a text as the matcher stems it, and the phrases; a decision in
  // `alsoDecisionIDs` that holds there is kept with no phrases when nothing matched
  matchTriggers(texts: string[], where: Where, alsoDecisionIDs: DecisionID[]): Promise<TriggerMatch[]>;
  // the title, decision and why of each of these versions that is still current
  readDecisionTexts(versions: PushedVersion[]): Promise<DecisionText[]>;
  // where the matcher finds `phrase` in the first text that holds it, or null
  readPhraseSpan(texts: string[], phrase: string): Promise<PhraseSpan | null>;
  readCursor(sessionID: string, transcriptPath: string): Promise<number>;
  // the versions delivered since the session's last start, and the matches left `prepared` since
  // `preparedSinceMs` whose version no check delivered, one for each decision
  readHistory(sessionID: string, preparedSinceMs: number): Promise<PushHistory>;
  // writes the check, its matches and the cursor at `check.source.to` in one transaction;
  // { kind: 'cursor-moved' } when the cursor is no longer `guard.expectedCursor`, and writes
  // nothing; a match is written `already-pushed` when another check of the session prepared its
  // version since `guard.inFlightSinceMs`, or a hook delivered it since the session's last start
  commitCheck(check: LoggedCheck, guard: CommitGuard): Promise<CommitResult>;
  markDelivered(checkID: string): Promise<void>;
  markSessionStart(sessionID: string, atMs: number): Promise<void>;
  readChecks(query: PushListQuery): Promise<LoggedCheck[]>;
}

interface Transcript {
  // the agent's text and each tool input from the byte offset to the last complete line, and the
  // file's size; with `to`, that range. A stretch over 64 KiB reads its last 64 KiB
  readAgentText(path: string, from: number, to?: number): Promise<TranscriptRead>;
  // the first message of the owner's that starts at or after the offset, or null
  readOwnerMessage(path: string, from: number): Promise<string | null>;
}
// adapters: transcript-file reads Claude Code's and Codex's transcript formats
```

The tables:

```text
push_checks
  id            text      -- the primary key
  session_id, cwd, moment  text
  transcript_path  text   -- null for a prompt check with no transcript
  from_offset, to_offset  integer  -- null with no transcript
  prompt_offset integer   -- on a prompt check with a transcript, where the owner's message goes in
  at            integer   -- epoch milliseconds
push_matches
  check_id      text      -- with decision_id, the primary key
  decision_id   text
  version       integer
  phrase, outcome text
push_cursors
  session_id, transcript_path  text  -- the primary key
  offset        integer
push_session_starts
  session_id    text
  at            integer
  after_check   integer   -- the last push_checks row written before the start
```

## Constraints

- A phrase matches when its words appear in the text in the same order and next to each other,
  after both are lower-cased and stemmed with FTS5's porter tokenizer. Each text is matched on its
  own. Similarity by meaning never pushes anything.
- A check considers only current decisions that `rungAt` places at the check's place, including one
  the index already shows: the index shows only the title.
- A check pushes at most 3 decisions, those whose matched phrase has the most words first, then the
  newest. The rest are logged as `over-cap`.
- A push shows at most 600 characters of each decision's text and reason, and ends a cut one with
  `… read it in full with decisions.get`. The whole push, header and lines included, stays within
  2,000 characters. A decision that doesn't fit in full shows as its ID and title with that pointer.
- A check skips a decision whose current version was delivered in the session since its last
  `SessionStart`, logged as `already-pushed`. A correction pushes again.
- A check skips a version that its own session wrote since the session's last `SessionStart`, or
  at any time when the session has no start, and logs it as `already-pushed`. The agent that wrote
  it already holds its text, so it takes none of the 3 push slots. After a later `SessionStart`,
  such as a compaction, the decision can be pushed again.
- The `SessionStart` hook calls the hidden `pushes.sessionStarted` after it prints the index, so a
  compaction or a resume starts the count again.
- The prompt moment checks the owner's message and the agent's text since the cursor, so a question
  the agent ended its turn on is matched when the owner replies. The tool moment checks the agent's
  text and the tool inputs since the cursor.
- Both moments share one cursor for each session and transcript. A subagent's transcript has its own
  cursor.
  A check whose cursor moved under it reads again from the new cursor, three times at most. Text a
  tool check already read, such as a question written before a tool call, isn't checked again at the
  next prompt.
- A match is logged `prepared` when the check commits, and `pushed` when the hook calls
  `pushes.delivered` after printing. Only a delivered push, another check's push still in flight,
  or a version the session wrote counts toward `already-pushed`, so a push the agent never saw goes
  out again. The next check in the session also pushes each match left `prepared` between 1 second
  and 10 minutes ago, within the cap.
- The log keeps no copy of the text checked. It keeps the transcript path and byte range, and
  `pushes.list` reads each excerpt from the transcript, or returns `null` when the file is gone. A
  prompt check records the transcript's size at the moment it reads it, because Claude Code writes
  the owner's message after the hook runs. `pushes.list` reads the owner's message as the first one
  at or after that offset.
- A match prepared less than a second ago may still be on its way to the agent, so only an older one
  goes out again. A check of the same session that prepares the same version within that second logs
  it `already-pushed`.
- A session start counts from the last check written before it, by row order, so a check and a start
  in the same millisecond keep their order.
- A hook that gets no answer from the daemon within 1 second pushes nothing, appends one line to
  `$XDG_STATE_HOME/mindbutter/hook.log`, and exits 0.
- `pushes.check` returns within 200 ms with 10,000 decisions in the store, reading at most 64 KiB of
  transcript. A longer stretch checks its last 64 KiB and moves the cursor to the end.
- The `PostToolUse` hook skips mindbutter's own tools. In Claude Code, `PostToolUseFailure` runs the
  same check.
- `pushes.check`, `pushes.delivered` and `pushes.sessionStarted` carry no tool metadata, so they are
  neither MCP tools nor in the CLI's help. `pushes.list` is the tool `mindbutter_pushes_list` and the
  command `mindbutter pushes list`, and the CLI's interceptor leaves its `sessionID` out.
- `decision_search` indexes each decision's trigger phrases too.
- mindbutter never checks a tool input that runs the `mindbutter decisions` or `mindbutter pushes`
  command, or the input of one of mindbutter's MCP tools, so a decision just recorded isn't pushed
  back.
- When the prompt hook gets no transcript path, it checks the owner's message alone, with no cursor,
  and logs the check with no source. When the tool hook gets none, it checks nothing.

## Designer's calls and assumptions

- **Phrases match by words, not by meaning.** A threshold on similarity from a small model is
  either too strict to fire or loose enough to push noise. nixie's push became useful through
  phrase matching and careful guidance on writing the phrases.
- **The push carries the decision and its why.** An agent mid-task needs enough
  to act on without another call.
- **The daemon reads the transcript itself.** The cursor and the read sit in one place, and
  the hook stays one call.
- **Push is its own module with its own port.** Its tables share the database file, and the store
  adapter implements both ports. The fake `PushStore` matches lower-cased words without stemming,
  and the stemming tests run only against store-sqlite. One contract suite in the push module's
  test utils runs against both.
- **Assumes Claude Code's `PostToolUse` and `UserPromptSubmit` hooks add `additionalContext` to the
  context without stopping the agent.** Its hooks docs say so. The builder checks both in a session.
- **Assumes Codex's `PostToolUse` and `UserPromptSubmit` hooks take `additionalContext`.** Its hooks
  docs describe `additionalContext` for command hooks. The builder checks both in Codex. When
  either fails, push serves only Claude Code, and the builder says so in the PR.
- **Assumes reading 64 KiB of transcript takes under 50 ms.** The builder times it on a long
  session's transcript.

## Accepted risks

- **A question the agent asks reaches the owner before any push**, whether it ends a turn or goes
  through a question tool. The push lands when the owner replies, and the owner can point the agent
  at it.
- **A phrase that is too broad pushes on unrelated work.** The owner sees it in the push log, and an
  agent corrects the record's phrases.
- **When the daemon is down at a session start, the count of delivered decisions doesn't restart.**
  A decision pushed before the compaction isn't pushed again in that session. It is still in the
  index or found by search.

## Builder decides

- The wording of the push text.
- How the transcript adapter finds the agent's text and tool inputs in each tool's format.
