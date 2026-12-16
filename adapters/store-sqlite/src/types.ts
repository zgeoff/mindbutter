// The tables as Kysely reads and writes them, written from the migrations by
// `bun run generate`. Times are ms since the epoch, and each json column holds JSON text.
export interface StoreTables {
  readonly decision_versions: {
    readonly decision_id: string;
    readonly version: number;
    readonly change: string;
    readonly reason: string | null;
    readonly title: string;
    readonly decision: string;
    readonly why: string;
    readonly holds: string;
    readonly rejected: string;
    readonly replaces: string;
    readonly triggers: string;
    readonly owner_words: string;
    readonly where_repo: string | null;
    readonly where_branch: string | null;
    readonly where_session_id: string;
    readonly agent: string;
    readonly cwd: string;
    readonly session_id: string;
    readonly request_hash: string;
    readonly written_at: number;
  };
  readonly version_sources: {
    readonly decision_id: string;
    readonly version: number;
    readonly transcript_path: string;
    readonly tool_use_id: string;
  };
  readonly push_checks: {
    readonly id: string;
    readonly session_id: string;
    readonly cwd: string;
    readonly moment: string;
    readonly transcript_path: string | null;
    readonly from_offset: number | null;
    readonly to_offset: number | null;
    readonly prompt_offset: number | null;
    readonly at: number;
  };
  readonly push_matches: {
    readonly check_id: string;
    readonly decision_id: string;
    readonly version: number;
    readonly phrase: string;
    readonly outcome: string;
  };
  readonly push_cursors: {
    readonly session_id: string;
    readonly transcript_path: string;
    readonly offset: number;
  };
  readonly push_session_starts: {
    readonly session_id: string;
    readonly at: number;
    readonly after_check: number;
  };
  readonly decision_vectors: {
    readonly decision_id: string;
    readonly chunk: number;
    readonly version: number;
    readonly vector: Uint8Array;
  };
}
