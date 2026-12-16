import type { Holds, Refusal, Where } from '../types.ts';

// Refuses a `repo` or `branch` decision that has no repo, and a `branch` decision that has no
// branch. `cwd` is the folder that mindbutter read the place from.
export function pickWhereRefusal(holds: Holds, where: Where, cwd: string): Refusal | null {
  if ((holds === 'repo' || holds === 'branch') && where.repo === null) {
    return { kind: 'no-repo', cwd };
  }

  if (holds === 'branch' && where.branch === null) {
    return { kind: 'no-branch', cwd };
  }

  return null;
}
