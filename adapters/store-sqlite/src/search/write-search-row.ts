import { sql } from 'kysely';
import type { Kysely } from 'kysely';
import type { StoreTables } from '../types.ts';
import { buildSearchRowSelect } from './build-search-row-select.ts';

// Rewrites the decision's row of decision_search from the version just appended.
interface AppendedVersion {
  readonly decisionID: string;
  readonly version: number;
}

export async function writeSearchRow(
  connection: Kysely<StoreTables>,
  version: AppendedVersion,
): Promise<void> {
  await sql`DELETE FROM decision_search WHERE decision_id = ${version.decisionID}`.execute(
    connection,
  );

  await sql`
    INSERT INTO decision_search (decision_id, title, decision, why, rejected, triggers)
    ${buildSearchRowSelect()}
    WHERE v.decision_id = ${version.decisionID} AND v.version = ${version.version}
  `.execute(connection);
}
