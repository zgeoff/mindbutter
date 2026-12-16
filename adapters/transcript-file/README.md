**@mindbutter/transcript-file** reads the agent's text and the owner's messages from a session's
transcript file, in Claude Code's or Codex's format, behind the `Transcript` port of
`@mindbutter/push`.

```ts
const transcript = createFileTranscript();

const read = await transcript.readAgentText('/home/ada/.claude/projects/kite/6c1e0b9a.jsonl', 0);
// → { kind: 'read', texts: ["I'll add a changelog entry."], from: 0, to: 4096 }
```

It reads from a byte offset to the last complete line, and at most 64 KiB at a time. The design is
in [Push](../../docs/design/first-build/push.md).
