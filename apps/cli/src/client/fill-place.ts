import { isRecord } from '@zgeoff/std';

// The procedures whose input names the caller's place. `list` takes no place unless the owner gives
// one, so it is not here.
const PLACED_VERBS = new Set(['record', 'correct', 'retract', 'search', 'index']);

interface Place {
  readonly cwd: string;
  readonly sessionID: string | undefined;
}

// Adds the caller's folder as `cwd` and its session as `sessionID` to the input of a procedure that
// takes them, when the input leaves them out. Any other input comes back unchanged.
export function fillPlace(path: readonly string[], input: unknown, place: Place): unknown {
  const [group, verb] = path;

  if (group !== 'decisions' || verb === undefined || !PLACED_VERBS.has(verb)) {
    return input;
  }

  if (!isRecord(input)) {
    return input;
  }

  return {
    cwd: place.cwd,
    ...(place.sessionID === undefined ? {} : { sessionID: place.sessionID }),
    ...input,
  };
}
