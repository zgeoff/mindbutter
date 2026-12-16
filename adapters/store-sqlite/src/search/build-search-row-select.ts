import { sql } from 'kysely';

// The SELECT that builds a decision_search row from decision_versions rows aliased `v`: the text
// of each rejected option and each trigger phrase joins into one column, a line each. The caller
// adds its WHERE.
export function buildSearchRowSelect() {
  return sql`
    SELECT v.decision_id, v.title, v.decision, v.why,
      (SELECT COALESCE(group_concat(json_extract(value, '$.option') || ': ' || json_extract(value, '$.why'), char(10)), '')
        FROM json_each(v.rejected)),
      (SELECT COALESCE(group_concat(value, char(10)), '') FROM json_each(v.triggers))
    FROM decision_versions AS v
  `;
}
