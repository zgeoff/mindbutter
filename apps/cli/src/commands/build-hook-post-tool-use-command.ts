import type { contract } from '@mindbutter/contract';
import type { ExtraCommand } from '@zgeoff/orpc-cli';
import { parsePostToolUseHook } from './parse-post-tool-use-hook.ts';

// `mindbutter hook post-tool-use`: reads a PostToolUse hook's JSON on stdin, and for a write that
// went through one of mindbutter's MCP tools, attaches the tool call's place in the transcript to
// the version it wrote. It prints `{}` and writes nothing else to stdout, which Claude Code reads.
export function buildHookPostToolUseCommand(
  readStdin: () => Promise<string>,
): ExtraCommand<typeof contract> {
  return {
    description:
      "Attaches the transcript place of an MCP write to the version it wrote. Reads the PostToolUse hook's JSON on stdin.",
    args: {},
    run: async (context) => {
      const stdin = await readStdin();

      const outcome = parsePostToolUseHook(stdin);

      if (outcome.kind === 'unreadable') {
        return { kind: 'usage', message: outcome.message };
      }

      if (outcome.kind === 'skip') {
        return { kind: 'ok', output: {}, human: outcome.reason };
      }

      await context.client.decisions.attachSource(outcome.call);

      return { kind: 'ok', output: {}, human: 'Attached the source.' };
    },
  };
}
