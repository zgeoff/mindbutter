import { buildFailure } from './build-failure.ts';
import { collectFlaggedIDs } from './collect-flagged-ids.ts';
import { collectScanBatches } from './collect-scan-batches.ts';
import type { ScanBatch } from './collect-scan-batches.ts';
import { SCORE_LANES } from './constants.ts';
import { parseJSON } from './parse-json.ts';
import { runInLanes } from './run-in-lanes.ts';
import type { Failure, ModAPI, ScoreRequest } from './types.ts';

interface Scan {
  readonly flaggedIDs: ReadonlySet<string>;

  // when set, nothing says that a message left unflagged is clean
  readonly failure: Failure | null;
}

// Runs the secret scan over what would be sent for each message.
export async function readFlaggedIDs(
  $: Pick<ModAPI, 'process'>,
  requests: readonly ScoreRequest[],
): Promise<Scan> {
  const flaggedIDs = new Set<string>();

  let failure: Failure | null = null;

  await runInLanes(collectScanBatches(requests), SCORE_LANES, async (batch) => {
    if (failure !== null) {
      return;
    }

    try {
      const flagged = await readBatch($, batch);

      if (flagged === null) {
        failure = { step: 'scores-scan', reason: 'unreadable-report' };
      } else {
        for (const id of flagged) {
          flaggedIDs.add(id);
        }
      }
    } catch (error) {
      failure = buildFailure('scores-scan', error);
    }
  });

  return { flaggedIDs, failure };
}

const COMMAND = [
  'gitleaks',
  'stdin',
  '--redact',
  '--no-banner',
  '--log-level',
  'error',
  '--report-format',
  'json',
  '--report-path',
  '-',

  // a message can hold the comment that tells gitleaks to pass over its line
  '--ignore-gitleaks-allow',
];

async function readBatch(
  $: Pick<ModAPI, 'process'>,
  batch: ScanBatch,
): Promise<readonly string[] | null> {
  const result = await $.process.run(COMMAND, {
    stdin: batch.text,

    // the config and the ignore file of the repo the session is in could silence a finding
    cwd: '/',
    env: { GITLEAKS_CONFIG: '', GITLEAKS_CONFIG_TOML: '' },
  });

  // 0 is no finding and 1 is some; any other code is a failed scan
  if (result.isStdoutTruncated || (result.exitCode !== 0 && result.exitCode !== 1)) {
    return null;
  }

  const flagged = collectFlaggedIDs(batch, parseJSON(result.stdout));

  // a failure of gitleaks can exit with 1 too, and then its report lists nothing
  return result.exitCode === 1 && flagged?.length === 0 ? null : flagged;
}
