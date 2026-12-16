# Contract

One oRPC contract defines every procedure. The CLI and the MCP server serve every procedure but
`attachSource`, which only mindbutter's own hook calls, so an agent reaches the same procedures
through Bash or through MCP tools. Build this part after the store.

## Shape

```mermaid
flowchart LR
  contract[contract lib] --> cli[mindbutter CLI]
  contract --> server[mindbutter serve]
  cli --> decisions[decisions module]
  mcp --> decisions
```

## Contracts

Each write carries its writer. The agent copies its session ID from the index header, because an MCP
server can't learn it:

```ts
const writer = { cwd: '/home/ada/src/kite', sessionID: '6c1e0b9a-2f4d-4c8e-9a51-3d7b2e8f1c40', agent: 'claude-code' };

await client.decisions.record({
  title: 'Release notes name each change a user can see',
  decision: 'Every release note lists each change a user can see, in plain words, and leaves out refactors.',
  why: 'Users read the notes to decide whether to upgrade, and refactors told them nothing.',
  rejected: [{ option: 'generate notes from commit subjects', why: 'subjects are written for maintainers' }],
  holds: 'repo',
  replaces: [],
  ownerWords: 'go with the second option for release notes',
  ...writer,
});
// → { kind: 'recorded', decisionID: 'dec_7Hq2', version: 1 }
//   or throws ORPCError NO_REPO, data { cwd: '/home/ada/src/kite' }
```

Correct it, retract it, read it, list, search and build the index:

```ts
await client.decisions.correct({ decisionID: 'dec_7Hq2', latestVersion: 1, changes: { holds: 'everywhere' }, reason: 'The owner said this holds in every repo.', ...writer });
// → { kind: 'corrected', decisionID: 'dec_7Hq2', version: 2 }
//   or throws ORPCError STALE_VERSION, data { decisionID: 'dec_7Hq2', current: 2 }

await client.decisions.retract({ decisionID: 'dec_7Hq2', latestVersion: 2, reason: 'An agent chose this; the owner never did.', ...writer });
// → { kind: 'retracted', decisionID: 'dec_7Hq2', version: 3 }

await client.decisions.get({ decisionID: 'dec_7Hq2' });
// → Decision, or throws ORPCError NOT_FOUND, data { decisionID: 'dec_7Hq2' }

await client.decisions.list({ cwd: writer.cwd, sessionID: writer.sessionID, holds: 'repo' });
// → { decisions: DecisionSummary[] }

await client.decisions.search({ query: 'what goes in release notes', cwd: writer.cwd, sessionID: writer.sessionID });
// → { searchMode: 'hybrid', hits: SearchHit[] }

await client.decisions.index({ cwd: writer.cwd, sessionID: writer.sessionID });
// → { text: 'mindbutter: the owner\'s decisions that hold here…', shown: 41, dropped: 0 }
```

The types, as zod schemas in the contract lib:

```ts
// contract lib. Every procedure but attachSource carries MCP tool metadata.
type DecisionID = string; // 'dec_' and a random suffix
type Holds = 'session' | 'branch' | 'repo' | 'everywhere';
type State = 'current' | 'replaced' | 'retracted';

interface Place {
  cwd: string; // absolute; mindbutter reads the repo and the branch here
  sessionID: string; // the agent's own session ID
}

interface Writer extends Place {
  agent: string; // the agent tool, such as 'claude-code' or 'codex'
}

interface DecisionFields {
  title: string; // one line, 1 to 100 characters
  decision: string; // what the owner chose, in the agent's words; not empty
  why: string; // the owner's reason; not empty
  rejected: { option: string; why: string }[]; // empty when the owner weighed no other option
  holds: Holds;
  replaces: DecisionID[]; // each decision this one replaces; no ID twice
  triggers: string[]; // 0 to 5 phrases, each one line of 1 to 60 characters; see Push
  ownerWords: string; // the start of the owner's message that made the decision, as written; 1 to 200 characters
}

type RecordInput = DecisionFields & Writer;
type CorrectInput = Writer & {
  decisionID: DecisionID;
  latestVersion: number; // the latest version the agent read
  // At least one field; `replaces` replaces the whole list; `where` fixes where the decision holds.
  changes: Partial<DecisionFields & { where: Decision['where'] }>;
  reason: string; // not empty
  restore?: true; // required to correct a retracted decision, which makes it current again
};
type RetractInput = Writer & { decisionID: DecisionID; latestVersion: number; reason: string };
type Written = { kind: 'recorded' | 'corrected' | 'retracted'; decisionID: DecisionID; version: number };

// Typed errors, each declared on the procedures that return it, with its data:
//   NOT_FOUND          { decisionID }        get, correct, retract; record and correct for an ID in `replaces`
//   STALE_VERSION      { decisionID, current } correct, retract
//   RETRACTED          { decisionID }        correct without `restore`
//   ALREADY_RETRACTED  { decisionID }        retract
//   NO_REPO, NO_BRANCH { cwd }               record, correct
//   REPLACES_CYCLE     { decisionIDs }       correct; the cycle's IDs in link order
//   REPLACES_WIDER     { decisionID }        record, correct; a link to a decision this one doesn't cover

interface DecisionVersion extends DecisionFields {
  version: number; // 1, 2, 3…
  change:
    | { kind: 'recorded' }
    | { kind: 'corrected'; reason: string }
    | { kind: 'retracted'; reason: string };
  writer: Writer & { writtenAt: string }; // who wrote this version, and when (ISO 8601, UTC)
  where: Decision['where'];
  transcript: { path: string; toolUseID: string } | null; // set by the PostToolUse hook; null shows none did
}

interface Decision {
  decisionID: DecisionID;
  where: { repo: string | null; branch: string | null; sessionID: string }; // the latest version's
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
  holds?: Holds; // with a place, the rung the index shows a decision on; without, its stored rung
  states?: State[]; // default ['current']
  since?: string; // recorded at or after
}; // with cwd and sessionID, only decisions that hold there

type SearchInput = Place & {
  query: string;
  limit?: number; // 1 to 50, default 10
  states?: State[]; // default ['current']
};
type SearchHit = DecisionSummary & { holdsHere: boolean; snippet: string };
type SearchResult = {
  searchMode: 'hybrid' | 'keyword' | 'keyword-fallback';
  unencoded: number; // decisions ranked by keywords only, because their vectors weren't ready
  hits: SearchHit[];
};

type IndexInput = Place;
type IndexResult = { text: string; shown: number; dropped: number }; // decision lines only

// Hidden from MCP and from the CLI's help; only the PostToolUse hook calls it.
type AttachSourceInput = { decisionID: DecisionID; version: number; transcriptPath: string; toolUseID: string };
```

The CLI's commands outside the contract:

```sh
mindbutter hook session-start   # reads the hook's JSON on stdin, prints the index, calls pushes.sessionStarted
mindbutter hook post-tool-use   # reads the hook's JSON on stdin, calls attachSource, pushes.check and pushes.delivered
mindbutter hook user-prompt-submit  # reads the hook's JSON on stdin, calls pushes.check and pushes.delivered
mindbutter serve                # the daemon: RPC at /rpc and MCP at /mcp on 127.0.0.1
```

## Constraints

- The decisions module returns each refusal as a `kind`-tagged value, and one function at the API
  edge maps it to the typed error above.
- When several refusals apply, the write returns the first in this order: `NOT_FOUND` for the
  decision, `ALREADY_RETRACTED`, `RETRACTED`, `STALE_VERSION`, `NOT_FOUND` for an ID in `replaces`,
  `REPLACES_WIDER`, `REPLACES_CYCLE`, `NO_REPO`, `NO_BRANCH`.
- `NO_REPO` and `NO_BRANCH` carry the `cwd` mindbutter read: the caller's on `record`, version 1's
  writer's on `correct`.
- Input that breaks a field's rule fails schema validation, and oRPC returns `BAD_REQUEST` naming
  the field. `correct` checks the same rules on the version it would write.
- The daemon runs on Elysia and listens only on 127.0.0.1, on `$MINDBUTTER_PORT` (default 4917). It
  serves the contract over oRPC's RPC handler at `/rpc` and over MCP's streamable HTTP at `/mcp`.
  The CLI calls the daemon over RPC. The daemon refuses a request whose `Host` header isn't
  `127.0.0.1` or `localhost` on its port, and any request that carries an `Origin` header, so no web
  page can reach it.
- An interceptor on the CLI's RPC link adds the CLI's working directory as `cwd` and
  `CLAUDE_CODE_SESSION_ID` as `sessionID` when the input leaves them out, for flags and `--input`
  JSON alike. It skips `list`, which the owner runs unscoped. With no
  `CLAUDE_CODE_SESSION_ID`, as in Codex, the agent passes `--session-id` from the index header. Over
  MCP, the agent passes every field.
- The MCP server registers only the procedures with tool metadata, through the registrar's filter,
  so `attachSource` and the push procedures the hooks call never become tools.
- When the daemon is down, `mindbutter hook session-start` builds the index from the database file
  in its own process, because the index needs no model. Every other command fails with a message
  that says to start `mindbutter serve`.
- `mindbutter serve` stops cleanly on SIGTERM: it refuses new calls, finishes those in flight, and
  closes the database.
- The MCP tools and the CLI commands come from the contract. Only the four commands above are
  written by hand.
- The CLI prints JSON by default, and readable text with `--human`.

## Designer's calls and assumptions

- **`list` takes a rung and a place.** The index's count line holds a `list` command that shows the
  decisions it left out, and the owner uses `list` to see what the store holds.
- **A correction of a retracted decision needs `restore`.** An agent fixing a typo on a retracted
  record would otherwise bring it back by accident.

- **The version the agent read is `latestVersion`.** `@zgeoff/orpc-cli` reserves `--version` for the
  CLI's own version, so a field named `version` on `correct` and `retract` gives no command.
- **The CLI names a flag by kebab-casing its field,** so `sessionID` is `--session-i-d` and
  `decisionID` is the positional `<decision-i-d>`. The index header gives the exact flag.
- **`search` and `index` are placeholders until their parts land.** `search` ranks by keywords in
  each decision's title, trigger phrases and owner words, and returns `searchMode: 'keyword'`.
  `index` lists the decision titles that hold at the place, under the header that carries the
  session ID.

## Builder decides

- Each MCP tool's description, by the tool description rules in the code-style skill. In the
  description of `mindbutter_decisions_record`, tell the agent to record only a decision the owner made, with
  the owner's reason and the options they turned down, and never the agent's own choice. Tell it to
  write trigger phrases that the owner or an agent would say or type when the decision comes up,
  such as a package name or a phrase like "changelog entry", and never a broad word that matches
  most work. Tell it to pick `branch` only for a decision about that branch's own work, and `repo`
  for one that should outlive the branch. In the description of `mindbutter_decisions_search`, tell the agent
  to search before asking the owner something they may have decided.
- The CLI's positionals, short flags and `--human` text.
