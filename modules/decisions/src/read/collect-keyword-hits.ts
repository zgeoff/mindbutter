import type { LatestVersion, SearchHit, State, Where } from '../types.ts';
import { collectSummaries } from './collect-summaries.ts';

interface KeywordQuery {
  readonly query: string;
  readonly place: Where;
  readonly limit: number;
  readonly states?: readonly State[] | undefined;

  // The decision text and reason of each decision's latest version, by decision ID.
  readonly texts?: ReadonlyMap<string, string> | undefined;
}

// Ranks the decisions that mention a word of the query in their title, trigger phrases, the start
// of the owner's message, or the text and reason, most words first and then newest first. A
// decision that doesn't hold at the place still ranks, with `holdsHere` false.
export function collectKeywordHits(
  latest: readonly LatestVersion[],
  query: KeywordQuery,
): SearchHit[] {
  const words = [
    ...new Set(
      query.query
        .toLowerCase()
        .split(/\W+/u)
        .filter((word) => word !== ''),
    ),
  ];

  const byID = new Map(latest.map((version) => [version.decisionID, version]));

  const ranked = collectSummaries(latest, { place: null, states: query.states }).flatMap(
    (entry) => {
      const version = byID.get(entry.summary.decisionID);

      const text = [
        entry.summary.title,
        ...(version?.triggers ?? []),
        version?.ownerWords ?? '',
        query.texts?.get(entry.summary.decisionID) ?? '',
      ]
        .join(' ')
        .toLowerCase();

      const matched = words.filter((word) => text.includes(word)).length;

      return matched === 0 ? [] : [{ summary: entry.summary, matched }];
    },
  );

  const here = new Set(
    collectSummaries(latest, {
      place: query.place,
      states: ['current', 'replaced', 'retracted'],
    }).map((entry) => entry.summary.decisionID),
  );

  const hits: SearchHit[] = [];

  for (const entry of ranked
    .toSorted(
      (left, right) =>
        right.matched - left.matched ||
        right.summary.recordedAt.localeCompare(left.summary.recordedAt),
    )
    .slice(0, query.limit)) {
    hits.push({
      ...entry.summary,
      holdsHere: here.has(entry.summary.decisionID),
      snippet: entry.summary.title,
    });
  }

  return hits;
}
