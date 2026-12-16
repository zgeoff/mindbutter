import { z } from 'zod';

export type SessionStartOutcome =
  | { readonly kind: 'place'; readonly place: { readonly cwd: string; readonly sessionID: string } }
  | { readonly kind: 'unreadable'; readonly message: string };

const hookSchema = z.object({
  session_id: z.string().min(1),
  cwd: z.string().min(1),
});

// Reads the JSON that a SessionStart hook gets on stdin: the session's ID and folder. Claude Code and
// Codex send other fields, such as `source`, that the index doesn't need.
export function parseSessionStartHook(stdin: string): SessionStartOutcome {
  const parsed = hookSchema.safeParse(parseJSON(stdin));

  if (!parsed.success) {
    return {
      kind: 'unreadable',
      message:
        'The hook input is not the JSON of a SessionStart hook: it needs session_id and cwd.',
    };
  }

  return { kind: 'place', place: { cwd: parsed.data.cwd, sessionID: parsed.data.session_id } };
}

function parseJSON(text: string): unknown {
  try {
    const value: unknown = JSON.parse(text);

    return value;
  } catch {
    return undefined;
  }
}
