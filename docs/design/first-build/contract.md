# Contract

One oRPC contract defines every procedure. The CLI and the MCP server serve all of it, so an agent
reaches the same procedures through Bash or through MCP tools.

## Shape

```mermaid
flowchart LR
  contract[contract lib] --> cli[mindbutter CLI]
  contract --> mcp[mindbutter mcp]
  cli --> decisions[decisions module]
  mcp --> decisions
```

## Contracts

Record a decision. The agent passes its own session ID, which the index header prints, because an
MCP server can't learn it:

```ts
const result = await client.decisions.record({
  title: 'Release notes name each change a user can see',
  decision: 'Every release note lists each change a user can see, in plain words, and leaves out refactors.',
  why: 'Users read the notes to decide whether to upgrade, and refactors told them nothing.',
  rejected: [{ option: 'generate notes from commit subjects', why: 'subjects are written for maintainers' }],
  holds: 'repo',
  replaces: [],
  cwd: '/home/ada/src/kite',
  sessionID: '6c1e0b9a-2f4d-4c8e-9a51-3d7b2e8f1c40',
  agent: 'claude-code',
  requestID: 'b2f0c6d1-8e3a-4f57-9c12-7a4e5d6b0f98',
});
// → { kind: 'recorded', decisionID: 'dec_7Hq2', version: 1 }
//   or { kind: 'no-repo', cwd: '/home/ada/src/kite' }
```

Correct it, retract it, read it, list, search and build the index:

```ts
await client.decisions.correct({
  decisionID: 'dec_7Hq2',
  version: 1,
  changes: { holds: 'everywhere' },
  reason: 'The owner said this holds in every repo.',
  cwd, sessionID, agent, requestID,
});
// → { kind: 'corrected', decisionID: 'dec_7Hq2', version: 2 }
//   or { kind: 'stale-version', decisionID: 'dec_7Hq2', current: 2 }

await client.decisions.retract({ decisionID: 'dec_7Hq2', version: 2, reason: 'An agent chose this; the owner never did.', cwd, sessionID, agent, requestID });
// → { kind: 'retracted', decisionID: 'dec_7Hq2', version: 3 }

await client.decisions.get({ decisionID: 'dec_7Hq2' });
// → { kind: 'found', decision: Decision } or { kind: 'not-found', decisionID: 'dec_7Hq2' }

await client.decisions.list({ cwd, sessionID, holds: 'repo' });
// → { decisions: DecisionSummary[] }

await client.decisions.search({ query: 'what goes in release notes', cwd, sessionID });
// → { searchMode: 'hybrid', hits: SearchHit[] }

await client.decisions.index({ cwd, sessionID });
// → { text: 'mindbutter: the owner\'s decisions that hold here…', shown: 41, dropped: 0 }
```

The types, as zod schemas in the contract lib:

```ts
// contract lib. Every procedure carries MCP tool metadata.
type DecisionID = string; // 'dec_' and a random suffix
type Holds = 'session' | 'branch' | 'repo' | 'everywhere';
type State = 'current' | 'replaced' | 'retracted';

interface Place {
  cwd: string; // absolute; mindbutter reads the repo and the branch here
  sessionID: string; // the agent's own session ID
}

interface Writer extends Place {
  agent: string; // the agent tool, such as 'claude-code' or 'codex'
  requestID: string; // a fresh UUID for each write
}

interface DecisionFields {
  title: string; // one line, 1 to 100 characters
  decision: string; // what the owner chose, in the agent's words; not empty
  why: string; // the owner's reason; not empty
  rejected: { option: string; why: string }[]; // empty when the owner weighed no other option
  holds: Holds;
  replaces: DecisionID[]; // each decision this one replaces
}

type RecordInput = DecisionFields & Writer;
type CorrectInput = Writer & {
  decisionID: DecisionID;
  version: number; // the latest version the agent read
  changes: Partial<DecisionFields>; // at least one field
  reason: string; // not empty
};
type RetractInput = Writer & { decisionID: DecisionID; version: number; reason: string };

type Written =
  | { kind: 'recorded' | 'corrected' | 'retracted'; decisionID: DecisionID; version: number };

type WriteRefusal =
  | { kind: 'not-found'; decisionID: DecisionID } // the decision, or an ID in `replaces`
  | { kind: 'stale-version'; decisionID: DecisionID; current: number }
  | { kind: 'already-retracted'; decisionID: DecisionID }
  | { kind: 'no-repo'; cwd: string }
  | { kind: 'no-branch'; cwd: string }
  | { kind: 'replaces-cycle'; decisionIDs: DecisionID[] }
  | { kind: 'request-id-reused'; requestID: string };

interface DecisionVersion extends DecisionFields {
  version: number; // 1, 2, 3…
  change:
    | { kind: 'recorded' }
    | { kind: 'corrected'; reason: string }
    | { kind: 'retracted'; reason: string };
  writer: Writer & { writtenAt: string }; // who wrote this version, and when (ISO 8601, UTC)
}

interface Decision {
  decisionID: DecisionID;
  where: { repo: string | null; branch: string | null; sessionID: string }; // from version 1
  state: State;
  replacedBy: DecisionID[];
  versions: DecisionVersion[]; // oldest first
}

interface DecisionSummary {
  decisionID: DecisionID;
  title: string; // the latest version's
  holds: Holds; // the latest version's
  where: Decision['where'];
  state: State;
  version: number; // the latest
  recordedAt: string; // version 1's writtenAt
}

type ListInput = Partial<Place> & {
  holds?: Holds; // only decisions on this rung
  states?: State[]; // default ['current']
  since?: string; // recorded at or after
}; // with cwd and sessionID, only decisions that hold there

type SearchInput = Place & {
  query: string;
  limit?: number; // 1 to 50, default 10
  states?: State[]; // default ['current']
};
type SearchHit = DecisionSummary & { holdsHere: boolean; snippet: string };
type SearchResult = { searchMode: 'hybrid' | 'keyword' | 'keyword-fallback'; hits: SearchHit[] };

type IndexInput = Place;
type IndexResult = { text: string; shown: number; dropped: number }; // decision lines only
```

The CLI's commands outside the contract:

```sh
mindbutter hook session-start   # reads the hook's JSON on stdin and prints the index
mindbutter mcp                  # serves every procedure as an MCP tool over stdio
```

## Constraints

- `record`, `correct` and `retract` return `Written` or one `WriteRefusal`. `get` returns
  `not-found` for an unknown ID. Every other procedure has no refusal.
- Input that breaks a field's rule above fails schema validation, and oRPC returns `BAD_REQUEST`
  naming the field. `correct` checks the same rules on the version it would write.
- The CLI fills `sessionID` from `CLAUDE_CODE_SESSION_ID`, `cwd` from its working directory, and
  `requestID` with a fresh UUID when the caller leaves them out. Over MCP, the agent passes every
  field.
- The MCP tools and the CLI commands come from the contract, with nothing written by hand except
  `hook session-start` and `mcp`.
- The CLI prints JSON by default, and readable text with `--human`.

## Designer's calls and assumptions

- **`list` takes a rung and a place.** The index's cut line names a `list` command that shows the
  decisions it left out, and the owner uses `list` to see what the store holds.
- **A write refusal is a value, and bad input is a schema error.** An agent can act on a refusal,
  such as reading again after `stale-version`. A bad field is fixed by sending better input.

## Builder decides

- Each MCP tool's description, by the tool description rules in the code-style skill. The
  description of `mindbutter_record` says to record only a decision the owner made, with the
  owner's reason and the options they turned down, and never the agent's own choice. The
  description of `mindbutter_search` says to search before asking the owner something they may have
  decided.
- The CLI's positionals, short flags and `--human` text.
