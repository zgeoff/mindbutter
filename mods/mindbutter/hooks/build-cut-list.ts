import { CUT_HEADING, MAX_LIST_CHARACTERS } from './constants.ts';
import { pickEntries } from './pick-entries.ts';
import type { Entry, LeftOutMessage, ReturnedMessage, Scores } from './types.ts';

interface Guide {
  // the messages named in a change of mind
  readonly changedIDs: ReadonlySet<string>;
  readonly scores: Scores;

  // the messages the secret scan flagged, which have no score
  readonly heldBackIDs: ReadonlySet<string>;
}

interface CutList {
  readonly text: string;
  readonly returnedBy: readonly ReturnedMessage[];
  readonly leftOut: readonly LeftOutMessage[];
}

export function buildCutList(entries: readonly Entry[], guide: Guide): CutList {
  // the heading and the blank line, less the line break that the first entry doesn't have
  const limit = MAX_LIST_CHARACTERS - CUT_HEADING.length - 1;
  const picked = pickEntries(entries, guide.changedIDs, guide.scores, limit);
  const kept: string[] = [];
  const returnedBy: ReturnedMessage[] = [];
  const leftOut: LeftOutMessage[] = [];

  for (const entry of entries) {
    const step = picked.get(entry.id);

    if (step === undefined) {
      leftOut.push({ id: entry.id, step: pickLeftOutStep(entry.id, guide) });
    } else {
      kept.push(entry.text);
      returnedBy.push({ id: entry.id, step });
    }
  }

  return { text: `${CUT_HEADING}\n\n${kept.join('\n')}`, returnedBy, leftOut };
}

function pickLeftOutStep(id: string, guide: Guide): LeftOutMessage['step'] {
  if (guide.changedIDs.has(id)) {
    return 'change-of-mind';
  }

  if (guide.heldBackIDs.has(id)) {
    return 'secret-scan';
  }

  return Object.hasOwn(guide.scores, id) ? 'scored' : 'newest';
}
