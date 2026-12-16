import type { contract } from '@mindbutter/contract';
import type { ExtraCommandContext } from '@zgeoff/orpc-cli';
import type { AfterOutput, CLIDeps } from '../types.ts';

export type HookDeps = Pick<CLIDeps, 'appendHookLog' | 'readStdin' | 'startTimer'> & {
  readonly afterOutput: AfterOutput;
};

export type Client = ExtraCommandContext<typeof contract>['client'];

// The input of `pushes.check`, as a hook builds it.
export interface PushCheckCall {
  readonly sessionID: string;
  readonly cwd: string;
  readonly transcriptPath: string | null;
  readonly moment: 'prompt' | 'tool';
  readonly prompt: string | null;
}

export type PushHookEvent = 'UserPromptSubmit' | 'PostToolUse' | 'PostToolUseFailure';

// What a hook has to say: the JSON it prints and the text `--human` prints, or why it gave up.
export type HookAnswer =
  | {
      readonly kind: 'answered';
      readonly output: unknown;
      readonly human: string;

      // Runs once the output is written, and never when the hook gave up before the answer came.
      readonly followUp?: () => Promise<void>;
    }
  | { readonly kind: 'failed'; readonly reason: string };
