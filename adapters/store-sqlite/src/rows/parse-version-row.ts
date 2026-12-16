import type { ReadVersion } from '@mindbutter/decisions';
import { z } from 'zod';
import type { StoreTables } from '../types.ts';
import { parseChange } from './parse-change.ts';

const rejectedSchema = z.array(z.object({ option: z.string(), why: z.string() }));
const textsSchema = z.array(z.string());
const holdsSchema = z.enum(['session', 'branch', 'repo', 'everywhere']);

export type VersionRow = StoreTables['decision_versions'] & {
  readonly transcript_path: string | null;
  readonly tool_use_id: string | null;
};

// A version read back from its row, joined with its source when it has one.
export function parseVersionRow(row: VersionRow): ReadVersion {
  return {
    decisionID: row.decision_id,
    version: row.version,
    change: parseChange(row.change, row.reason),
    title: row.title,
    decision: row.decision,
    why: row.why,
    rejected: rejectedSchema.parse(JSON.parse(row.rejected)),
    holds: holdsSchema.parse(row.holds),
    replaces: textsSchema.parse(JSON.parse(row.replaces)),
    triggers: textsSchema.parse(JSON.parse(row.triggers)),
    ownerWords: row.owner_words,
    writer: {
      cwd: row.cwd,
      sessionID: row.session_id,
      agent: row.agent,
      writtenAt: new Date(row.written_at).toISOString(),
    },
    where: { repo: row.where_repo, branch: row.where_branch, sessionID: row.where_session_id },
    transcript:
      row.transcript_path === null || row.tool_use_id === null
        ? null
        : { path: row.transcript_path, toolUseID: row.tool_use_id },
  };
}
