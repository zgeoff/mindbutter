import type { LatestVersion } from '@mindbutter/decisions';
import { z } from 'zod';
import { parseChange } from './parse-change.ts';

const textsSchema = z.array(z.string());
const holdsSchema = z.enum(['session', 'branch', 'repo', 'everywhere']);

const latestRowSchema = z.object({
  decision_id: z.string(),
  version: z.number(),
  change: z.string(),
  reason: z.string().nullable(),
  title: z.string(),
  holds: z.string(),
  replaces: z.string(),
  triggers: z.string(),
  owner_words: z.string(),
  where_repo: z.string().nullable(),
  where_branch: z.string().nullable(),
  where_session_id: z.string(),
  agent: z.string(),
  cwd: z.string(),
  session_id: z.string(),
  written_at: z.number(),
  recorded_at: z.number(),
});

export const latestRowsSchema = z.array(latestRowSchema);

export type LatestRow = z.output<typeof latestRowSchema>;

// The latest version of a decision from its row, without the long text.
export function parseLatestRow(row: LatestRow): LatestVersion {
  return {
    decisionID: row.decision_id,
    version: row.version,
    change: parseChange(row.change, row.reason),
    title: row.title,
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
    recordedAt: new Date(row.recorded_at).toISOString(),
  };
}
