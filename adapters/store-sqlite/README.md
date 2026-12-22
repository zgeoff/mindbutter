**@mindbutter/store-sqlite** keeps the decisions store in one SQLite file, behind the
`DecisionStore` port of `@mindbutter/decisions` and the `PushStore` port of `@mindbutter/push`. It
is the only package that imports Kysely and `bun:sqlite`. The design is in
[Store](../../docs/design/first-build/store.md) and [Push](../../docs/design/first-build/push.md).

- Every write transaction runs `BEGIN IMMEDIATE`, so it holds the write lock before it reads.
- Every read snapshot runs a deferred `BEGIN`, so its reads see one snapshot and wait on no writer.
- The file runs in WAL mode with a 5-second busy timeout.
- `openReadOnlySQLiteStore` opens an existing file for reading only, for a process that has no
  daemon. It never creates or migrates the file. The caller sets how long a read waits for a lock,
  because the wait blocks the caller's thread.
- Numbered migrations in `src/migrations/` run forward only, under the same lock.
- `bun run generate` writes the row types in `src/types.ts` from the migrations, and a test fails
  when they are stale.
- Triggers refuse every `UPDATE`, every `DELETE` and every replacing insert on `decision_versions`
  and `version_sources`, on any connection.
- The push log lives in the same file: `push_checks`, `push_matches`, `push_cursors` and
  `push_session_starts`. The store commits a check and the move of its cursor in one transaction,
  and only when the cursor is still where the check started.
- For search, the store keeps two projections of the latest versions: `decision_search`, an FTS5
  table with the porter tokenizer that each append rewrites in the same transaction, and
  `decision_vectors`, one row of 256 int8 numbers for each chunk of a decision's text.
  `writeVectors` changes nothing unless the version is the decision's latest.
- Trigger phrases match with FTS5's porter tokenizer, in a temp table: a phrase matches when its
  stemmed words stand in a text in order and next to each other. The tokenizer remembers each phrase
  it has stemmed.
