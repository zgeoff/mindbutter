**@mindbutter/push** holds the rules for pushing the owner's decisions to an agent mid-task. It
reads the new text of a session from its transcript, matches it against each decision's trigger
phrases by words in order, logs every check, and builds the text that goes into the agent's context.
It reaches the log and the transcript through two ports and does no I/O.

```ts
const push = createPush({ store, transcript, workspace, clock, newCheckID });

const check = await push.check({ ...place, transcriptPath, moment: 'tool', prompt: null });
// → { checkID: 'chk_2Fq8', context: 'mindbutter: a decision of the owner…', pushed: ['dec_7Hq2'] }
```

The design is in [Push](../../docs/design/first-build/push.md).
