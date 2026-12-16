# Push

- **Decision records:** [0007](../../decisions/0007-agents-get-an-index-by-scope.md)

The index holds only what fits, and an agent mid-task rarely thinks to search. So when the owner
speaks, and each time the agent acts, mindbutter matches the new text against each decision's
trigger phrases and puts a matching decision in front of the agent. Every check goes in a log, so
the owner can see what was pushed, when and why, and tune the phrases. Build this part after the
index.

## Shape

```mermaid
flowchart LR
  prompt[UserPromptSubmit hook] -->|"the owner's message, the agent's last message"| server[mindbutter serve]
  tool[PostToolUse hook] -->|"tool input, the agent's text since the last check"| server
  server -->|"phrase match"| triggers[(trigger phrases)]
  server --> log[(push log)]
  server -->|"additionalContext"| agent
```

## Contracts

Each record gains its trigger phrases, as a field of `DecisionFields` in the contract:

```ts
// contract lib, on DecisionFields
triggers: string[]; // 0 to 5 phrases, each one line of 1 to 60 characters
```

```ts
await client.decisions.record({ ...fields, triggers: ['release notes', 'changelog entry', 'what changed for users'], ...writer });
```

A check, which both hooks call:

```ts
await client.push.check({
  sessionID: '6c1e0b9a-2f4d-4c8e-9a51-3d7b2e8f1c40',
  cwd: '/home/ada/src/kite',
  moment: 'tool', // or 'prompt'
  texts: ['bun add conventional-changelog', 'I will generate the changelog from the commits.'],
});
// → { context: 'mindbutter: a decision of the owner\'s bears on this…', pushed: ['dec_7Hq2'] }
//   or { context: null, pushed: [] }
```

The text a push adds:

```text
mindbutter: a decision of the owner's bears on what you are doing. Follow it, or tell the owner why not.
- dec_7Hq2 Release notes name each change a user can see (matched "changelog entry")
  Every release note lists each change a user can see, in plain words, and leaves out refactors.
  Why: users read the notes to decide whether to upgrade.
```

Reading the log:

```ts
await client.push.list({ sessionID: '6c1e0b9a-2f4d-4c8e-9a51-3d7b2e8f1c40' });
// → { checks: PushCheck[] }, newest first
```

```ts
// contract lib
interface PushCheck {
  at: string; // ISO 8601, UTC
  sessionID: string;
  moment: 'prompt' | 'tool';
  matches: {
    decisionID: DecisionID;
    version: number;
    phrase: string; // the trigger phrase that matched
    excerpt: string; // up to 200 characters of the text around the match
    outcome: 'pushed' | 'already-pushed' | 'over-cap';
  }[]; // empty when nothing matched
}
```

The tables:

```text
push_checks
  id            text      -- the primary key
  session_id, cwd, moment  text
  at            integer   -- epoch milliseconds
push_matches
  check_id      text      -- with decision_id, the primary key
  decision_id   text
  version       integer
  phrase, excerpt, outcome text
push_cursors
  session_id    text      -- the primary key
  transcript_offset integer -- how far the PostToolUse hook has read the transcript
```

## Constraints

- A phrase matches when its words appear in the text in the same order and next to each other,
  after both are lower-cased and stemmed with FTS5's porter tokenizer. Similarity by meaning never
  pushes anything.
- A check considers only current decisions that `rungAt` places at the check's place.
- A check pushes at most 3 decisions, those whose matched phrase is longest first, then the newest.
  The rest are logged as `over-cap`.
- A check skips a decision already pushed in the session since its last `SessionStart`, logged as
  `already-pushed`. A compaction starts the count again.
- The `UserPromptSubmit` hook checks the owner's message and the agent's last message before it,
  read from the transcript, so a question the agent ended its turn on is matched when the owner
  replies.
- The `PostToolUse` hook checks the tool's input and the agent's text written since its last check,
  read from the transcript from the session's stored offset.
- A push adds at most 2,000 characters, through `hookSpecificOutput.additionalContext`.
- Every check writes one row to `push_checks`, and one row to `push_matches` for each match, pushed
  or not.
- A hook that gets no answer from the daemon within 1 second pushes nothing and exits 0.
- `push.check` returns within 200 ms with 10,000 decisions in the store.

## Designer's calls and assumptions

- **Phrases match by words, not by meaning.** A threshold on similarity from a small model is
  either too strict to fire or loose enough to push noise. nixie's push became useful through
  phrase matching and careful guidance on writing the phrases.
- **The push carries the decision and its why, not just the gist.** An agent mid-task needs enough
  to act on without another call.
- **Assumes Claude Code's `PostToolUse` and `UserPromptSubmit` hooks add `additionalContext` to the
  context without stopping the agent.** Its hooks docs say so. The builder checks both in a session.
- **Assumes Codex's `PostToolUse` and `UserPromptSubmit` hooks take `additionalContext`.** Its hooks
  docs describe `additionalContext` for command hooks. The builder checks both in Codex. When
  either fails, the push serves Claude Code only there, and the builder says so in the PR.
- **Assumes reading the transcript from a stored offset stays under 50 ms a check.** The builder
  times it on a long session's transcript.

## Accepted risks

- **A question the agent ends its turn on reaches the owner before any push.** The push lands when
  the owner replies, and the agent sees the decision then.
- **A phrase that is too broad pushes on unrelated work.** The owner sees it in the push log, and an
  agent corrects the record's phrases.

## Builder decides

- The wording of the push text.
- How the hooks find the agent's messages in each tool's transcript format.
