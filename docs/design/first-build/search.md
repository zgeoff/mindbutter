# Search

- **Decision records:** [0006](../../decisions/0006-where-a-decision-holds-is-a-fixed-ladder.md)

Records have no topic, so an agent finds what a decision is about by searching its text. Search
ranks each decision's latest version by keywords and by meaning, and merges the two rankings, as
nixie's memory search does. Build this part last. It ships unless the owner's answer to the open
question in the [README](./README.md) says otherwise.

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
  encode(texts: string[], as: 'query' | 'document'): Promise<Float32Array[]>; // L2-normalised, one per text
  // Splits a text longer than the encoder reads whole into chunks it does read whole.
  splitText(text: string): string[];
}
```

The store's search methods are in the `DecisionStore` port in [Store](./store.md). Their tables:

```text
decision_search            -- FTS5, porter stemming, over the latest version's title, decision,
                           -- why and rejected options; each append rewrites the decision's row
decision_vectors
  decision_id, chunk      -- the primary key; one row per chunk of the decision's text
  version       integer   -- the version whose text was encoded
  vector        blob      -- 256 int8 numbers
```

## Constraints

- Search covers every decision in the store, whatever its rung, in the states the caller asks for. Each hit says whether it holds at
  the caller's place.
- Search ranks by FTS5 BM25 and by vector similarity over the decisions in the asked states, and
  merges the two rankings by reciprocal rank fusion with k = 60. It cuts to `limit` after the merge.
- The keyword query joins the query's words with `OR`, each word in double quotes with any double
  quote inside it doubled, so no word reads as FTS5 syntax. A query with no letters or digits returns no keyword matches.
- A decision's text is its title, decision, why and rejected options. When `splitText` splits it,
  each chunk gets a vector, and the decision scores by its best chunk.
- Search drops a vector match below a similarity of 0.3, and keeps every keyword match.
- When no encoder is wired, `searchMode` is `keyword`. When the encoder fails on a query, search
  ranks by keywords alone, and `searchMode` is `keyword-fallback`.
- `record` and `correct` encode the new version's text after the write commits, and write its
  vector. A write still succeeds when encoding fails, and search encodes that decision later.
- Before it ranks, search encodes up to 50 decisions whose vectors are missing or older than their
  latest version, within 2 seconds. Those it doesn't reach rank by keywords only, and `unencoded`
  counts them.
- A vector write for an older version than the one stored changes nothing.
- A vector is the encoder's output cut to its first 256 numbers, normalised again, clipped to ±0.3
  and scaled to int8, as nixie stores them.

## Designer's calls and assumptions

- **Vectors live in their own table, one row per chunk.** mindbutter deletes nothing, so a
  stored vector never outlives its text, and no process encodes the whole store at start. Search
  compares the query with every stored vector, which is fast at this size.
- **Assumes a cold CLI search loads the encoder in under 2 seconds.** nixie's figures come from a
  warm process. The builder times `mindbutter decisions search` from a cold start and gives the
  time in the PR. The MCP server lives for the whole session, so it loads the encoder once.

## Builder decides

- Where the model files download to, and the script that fetches and checks them.
- The snippet's length.
