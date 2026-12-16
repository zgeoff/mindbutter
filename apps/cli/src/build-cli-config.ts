import { contract } from '@mindbutter/contract';
import type { CLIConfig } from '@zgeoff/orpc-cli';
import { buildHookPostToolUseCommand } from './commands/build-hook-post-tool-use-command.ts';
import { buildHookSessionStartCommand } from './commands/build-hook-session-start-command.ts';
import { buildHookUserPromptSubmitCommand } from './commands/build-hook-user-prompt-submit-command.ts';
import { buildServeCommand } from './commands/build-serve-command.ts';
import { formatDecision } from './human/format-decision.ts';
import { formatHits } from './human/format-hits.ts';
import { formatPushChecks } from './human/format-push-checks.ts';
import { formatSummaries } from './human/format-summaries.ts';
import { formatWritten } from './human/format-written.ts';
import type { AfterOutput, CLIDeps } from './types.ts';

// The CLI's shape: one command for each procedure of the contract but the hidden ones the hooks
// call, and the commands no procedure backs.
export function buildCLIConfig(
  deps: Pick<
    CLIDeps,
    'appendHookLog' | 'env' | 'readStdin' | 'readLocalIndex' | 'startTimer' | 'waitForStopSignal'
  > & { readonly afterOutput: AfterOutput },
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
      'pushes.check': { hidden: true },
      'pushes.delivered': { hidden: true },
      'pushes.sessionStarted': { hidden: true },
      'pushes.list': { human: (output) => formatPushChecks(output.checks) },
    },
    extra: {
      serve: buildServeCommand(deps),
      'hook session-start': buildHookSessionStartCommand(deps),
      'hook post-tool-use': buildHookPostToolUseCommand(deps),
      'hook user-prompt-submit': buildHookUserPromptSubmitCommand(deps),
    },
  } satisfies CLIConfig<typeof contract>;
}
