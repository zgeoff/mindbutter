import type { StoredVersion } from '@mindbutter/decisions';
import type { StoreTables } from '../types.ts';

// The row that stores a version, with the hash of the write that made it.
export function buildVersionRow(
  version: StoredVersion,
  requestHash: string,
): StoreTables['decision_versions'] {
  return {
    decision_id: version.decisionID,
    version: version.version,
    change: version.change.kind,
    reason: version.change.kind === 'recorded' ? null : version.change.reason,
    title: version.title,
    decision: version.decision,
    why: version.why,
    holds: version.holds,
    rejected: JSON.stringify(version.rejected),
    replaces: JSON.stringify(version.replaces),
    triggers: JSON.stringify(version.triggers),
    owner_words: version.ownerWords,
    where_repo: version.where.repo,
    where_branch: version.where.branch,
    where_session_id: version.where.sessionID,
    agent: version.writer.agent,
    cwd: version.writer.cwd,
    session_id: version.writer.sessionID,
    request_hash: requestHash,
    written_at: Date.parse(version.writer.writtenAt),
  };
}
