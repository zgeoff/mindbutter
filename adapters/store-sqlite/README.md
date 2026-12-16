**@mindbutter/store-sqlite** keeps the decisions store in one SQLite file, behind the
`DecisionStore` port of `@mindbutter/decisions`. It is the only package that imports Kysely and
`bun:sqlite`. The design is in [Store](../../docs/design/first-build/store.md).

- Every write transaction runs `BEGIN IMMEDIATE`, so it holds the write lock before it reads.
- Every read snapshot runs a deferred `BEGIN`, so its reads see one snapshot and wait on no writer.
- The file runs in WAL mode with a 5-second busy timeout.
- `openReadOnlySQLiteStore` opens an existing file for reading only, for a process that has no
  daemon. It never creates or migrates the file.
- Numbered migrations in `src/migrations/` run forward only, under the same lock.
- `bun run generate` writes the row types in `src/types.ts` from the migrations, and a test fails
  when they are stale.
- Triggers refuse every `UPDATE`, every `DELETE` and every replacing insert on `decision_versions`
  and `version_sources`, on any connection.
