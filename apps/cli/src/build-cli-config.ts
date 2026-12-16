import { contract } from '@mindbutter/contract';
import type { CLIConfig } from '@zgeoff/orpc-cli';
import { buildHookPostToolUseCommand } from './commands/build-hook-post-tool-use-command.ts';
import { buildHookSessionStartCommand } from './commands/build-hook-session-start-command.ts';
import { buildServeCommand } from './commands/build-serve-command.ts';
import { formatDecision } from './human/format-decision.ts';
import { formatHits } from './human/format-hits.ts';
import { formatSummaries } from './human/format-summaries.ts';
import { formatWritten } from './human/format-written.ts';
import type { CLIDeps } from './types.ts';

// The CLI's shape: one command for each procedure of the contract but the hidden `attachSource`,
// and the commands no procedure backs.
export function buildCLIConfig(
  deps: Pick<CLIDeps, 'env' | 'readStdin' | 'waitForStopSignal' | 'readLocalIndex' | 'startTimer'>,
) {
  return {
    name: 'mindbutter',
    contract,
    overrides: {
      'decisions.record': { human: formatWritten },
      'decisions.correct': { positionals: ['decisionID', 'latestVersion'], human: formatWritten },
      'decisions.retract': { positionals: ['decisionID', 'latestVersion'], human: formatWritten },
      'decisions.get': { positionals: ['decisionID'], human: formatDecision },
      'decisions.list': { human: (output) => formatSummaries(output.decisions) },
      'decisions.search': { positionals: ['query'], human: (output) => formatHits(output.hits) },
      'decisions.index': { human: (output) => output.text },
      'decisions.attachSource': { hidden: true },
    },
    extra: {
      serve: buildServeCommand(deps),
      'hook session-start': buildHookSessionStartCommand(deps),
      'hook post-tool-use': buildHookPostToolUseCommand(deps.readStdin),
    },
  } satisfies CLIConfig<typeof contract>;
}
