import type { DecisionIDSource } from '../types.ts';

// Gives dec_1, dec_2 and on, so a test knows each ID in advance.
export function buildCountingIDSource(): DecisionIDSource {
  let count = 0;

  return () => {
    count += 1;

    return `dec_${count}`;
  };
}
