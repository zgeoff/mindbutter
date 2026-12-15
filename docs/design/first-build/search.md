# Search

- **Decision records:** [0006](../../decisions/0006-where-a-decision-holds-is-a-fixed-ladder.md)

Records have no topic, so an agent finds what a decision is about by searching its text. Search
ranks each decision's latest version by keywords and by meaning, and merges the two rankings, as
nixie's memory search does.

## Shape

```mermaid
flowchart LR
  search[decisions.search] --> module[decisions module]
  module -->|"keywords"| fts[FTS5 table]
  module -->|"meaning"| encoder[Encoder]
  module --> vectors[vector table]
  module -->|"merged ranking"| search
```

## Contracts

The encoder, a port in the decisions module, copied from nixie's:

```ts
// decisions module. Adapters: encoder-onnx (mdbr-leaf-ir, int8, on onnxruntime-node), and a fake.
interface Encoder {
  encode(text: string, as: 'query' | 'document'): Promise<Float32Array>; // L2-normalised
}
```

What the store adds for search:

```ts
// decisions module, on DecisionStore beside the methods in the store doc.
interface DecisionStore {
  // …existing methods
  searchKeywords(query: string, limit: number): Promise<{ decisionID: DecisionID; snippet: string }[]>; // best first
  readVectors(): Promise<{ decisionID: DecisionID; version: number; vector: Int8Array }[]>;
  writeVector(decisionID: DecisionID, version: number, vector: Int8Array): Promise<void>; // replaces the row
}
```

```text
decision_search            -- FTS5, porter stemming, over the latest version's title, decision,
                           -- why and rejected options; appendVersion keeps it current
decision_vectors
  decision_id   text      -- the primary key; one row per decision
  version       integer   -- the version whose text was encoded
  vector        blob      -- 256 int8 numbers
```

## Constraints

- Search covers every decision in the store, whatever its rung. Each hit says whether it holds at
  the caller's place.
- Search ranks by FTS5 BM25 and by vector similarity, and merges the two rankings by reciprocal
  rank fusion with k = 60. It quotes each query word, so no word reads as FTS5 syntax.
- Search drops a vector match below a similarity of 0.3, and keeps every keyword match.
- When no encoder is wired, `searchMode` is `keyword`. When the encoder fails on a query, search
  ranks by keywords alone, and `searchMode` is `keyword-fallback`.
- `record` and `correct` encode the new version's text after the write commits, and write its
  vector. A write still succeeds when encoding fails.
- Before it ranks, search encodes each decision whose vector row is missing or older than its
  latest version.
- A vector is the encoder's output cut to its first 256 numbers, normalised again, clipped to ±0.3
  and scaled to int8, as nixie stores them.

## Designer's calls and assumptions

- **Search ranks by keywords and by meaning.** An agent searches in its own words, which rarely
  match the record's. On nixie's test questions, keyword search found the right item in the top 5
  for 0.46 of the paraphrased questions, and merging it with search by meaning found more. The
  encoder adapter and the merge copy nixie's. It is an open question in the [README](./README.md).
- **Vectors live in their own table, one row per decision.** mindbutter deletes nothing, so a
  stored vector never outlives its text, and no process encodes the whole store at start. Search
  compares the query with every stored vector, which is fast at this size.
- **Assumes a cold CLI search loads the encoder in under 2 seconds.** nixie's figures come from a
  warm process. The builder times `mindbutter decisions search` from a cold start and gives the
  time in the PR. The MCP server lives for the whole session, so it loads the encoder once.

## Builder decides

- Where the model files download to, and the script that fetches and checks them.
- The snippet's length.
