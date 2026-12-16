import { z } from 'zod';

// Each typed error of the contract, with the data it carries. A procedure declares only the ones
// it returns.
export const errors = {
  notFound: {
    NOT_FOUND: {
      message:
        'No decision has that ID. Call mindbutter_decisions_list or mindbutter_decisions_search to find the ID.',
      data: z.object({ decisionID: z.string() }),
    },
  },
  staleVersion: {
    STALE_VERSION: {
      message:
        'The decision has a newer version. Read it with mindbutter_decisions_get, then write again with `latestVersion` set to the current one.',
      data: z.object({ decisionID: z.string(), current: z.number().int() }),
    },
  },
  retracted: {
    RETRACTED: {
      message:
        "The decision is retracted. To withdraw the retraction, correct it with `restore` set to true: it becomes current, or replaced while a decision that isn't retracted lists it in `replaces`.",
      data: z.object({ decisionID: z.string() }),
    },
  },
  alreadyRetracted: {
    ALREADY_RETRACTED: {
      message: 'The decision is already retracted.',
      data: z.object({ decisionID: z.string() }),
    },
  },
  noRepo: {
    NO_REPO: {
      message:
        'The decision holds on a repo or a branch, but `cwd` is not in a git repo. When you record, pass the folder of the repo, or hold on session or everywhere. When you correct, `cwd` is the folder the decision was first written from, so set `changes.holds` to session or everywhere, or fix its place in `changes.where`.',
      data: z.object({ cwd: z.string() }),
    },
  },
  noBranch: {
    NO_BRANCH: {
      message:
        'The decision holds on a branch, but the repo is on a detached HEAD. When you record, check out a branch, or hold on repo, session or everywhere. When you correct, `cwd` is the folder the decision was first written from, so set `changes.holds` to repo, session or everywhere, or fix its place in `changes.where`.',
      data: z.object({ cwd: z.string() }),
    },
  },
  replacesCycle: {
    REPLACES_CYCLE: {
      message:
        'The replacement links would make a decision replace itself. Remove one of the IDs in `replaces`.',
      data: z.object({ decisionIDs: z.array(z.string()) }),
    },
  },
  replacesWider: {
    REPLACES_WIDER: {
      message:
        'A decision in `replaces` holds in more places than this one covers. Replace only decisions that hold where this one holds, or widen this decision with `holds`.',
      data: z.object({ decisionID: z.string() }),
    },
  },
} as const;
