import { z } from 'zod';
import type { PushCheckCall } from '../hooks/types.ts';

export type UserPromptSubmitOutcome =
  | { readonly kind: 'check'; readonly check: PushCheckCall }
  | { readonly kind: 'unreadable'; readonly message: string };

const hookSchema = z.object({
  session_id: z.string().min(1),
  cwd: z.string().min(1),
  transcript_path: z.string().nullish(),
  prompt: z.string(),
});

// Reads the JSON that a UserPromptSubmit hook gets on stdin: the session, its folder and transcript,
// and the owner's message. It becomes the input of a push check on the prompt moment. With no
// transcript path, as Codex may send, the check reads the owner's message alone.
export function parseUserPromptSubmitHook(stdin: string): UserPromptSubmitOutcome {
  const parsed = hookSchema.safeParse(parseJSON(stdin));

  if (!parsed.success) {
    return {
      kind: 'unreadable',
      message:
        'The hook input is not the JSON of a UserPromptSubmit hook: it needs session_id, cwd, transcript_path and prompt.',
    };
  }

  const transcriptPath = parsed.data.transcript_path ?? '';

  return {
    kind: 'check',
    check: {
      sessionID: parsed.data.session_id,
      cwd: parsed.data.cwd,
      transcriptPath: transcriptPath === '' ? null : transcriptPath,
      moment: 'prompt',
      prompt: parsed.data.prompt,
    },
  };
}

function parseJSON(text: string): unknown {
  try {
    const value: unknown = JSON.parse(text);

    return value;
  } catch {
    return undefined;
  }
}
