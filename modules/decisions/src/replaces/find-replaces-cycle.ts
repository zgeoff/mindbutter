import type { DecisionID } from '../types.ts';

// The IDs of a cycle of replacement links that runs from `start` back to `start`, in link order,
// or null when no link path returns to it.
export function findReplacesCycle(
  links: ReadonlyMap<DecisionID, readonly DecisionID[]>,
  start: DecisionID,
): DecisionID[] | null {
  return walkLinks(links, start, [start], new Set([start]));
}

function walkLinks(
  links: ReadonlyMap<DecisionID, readonly DecisionID[]>,
  start: DecisionID,
  path: readonly DecisionID[],
  visited: Set<DecisionID>,
): DecisionID[] | null {
  const current = path.at(-1) ?? start;

  for (const next of links.get(current) ?? []) {
    if (next === start) {
      return [...path];
    }

    if (!visited.has(next)) {
      visited.add(next);

      const cycle = walkLinks(links, start, [...path, next], visited);

      if (cycle !== null) {
        return cycle;
      }
    }
  }

  return null;
}
