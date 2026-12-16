import { isRecord } from '@zgeoff/std';
import { z } from 'zod';
import type { PushCheckCall } from '../hooks/types.ts';

interface AttachSourceCall {
  readonly decisionID: string;
  readonly version: number;
  readonly transcriptPath: string;
  readonly toolUseID: string;
}

export type PostToolUseOutcome =
  | {
      readonly kind: 'tool';

      // PostToolUseFailure runs the same push check as PostToolUse.
      readonly event: 'PostToolUse' | 'PostToolUseFailure';

      // Set for a write through one of mindbutter's MCP write tools that returned a decision.
      readonly attach: AttachSourceCall | null;

      // Null for a tool of mindbutter's own, and when the hook gave no session, folder or transcript.
      readonly check: PushCheckCall | null;
    }
  | { readonly kind: 'unreadable'; readonly message: string };

// Only the write tools of the MCP server registered as `mindbutter`. Another server's tool of the
// same name, a plugin's included, must not attach its transcript as a source.
const WRITE_TOOLS: ReadonlySet<string> = new Set([
  'mcp__mindbutter__mindbutter_decisions_record',
  'mcp__mindbutter__mindbutter_decisions_correct',
  'mcp__mindbutter__mindbutter_decisions_retract',
]);

const hookSchema = z.object({
  hook_event_name: z.string().optional(),
  session_id: z.string().min(1).nullish(),
  cwd: z.string().min(1).nullish(),
  tool_name: z.string(),
  tool_use_id: z.string().min(1),
  transcript_path: z.string().nullish(),
  tool_response: z.unknown().optional(),
});

// Reads the JSON of a PostToolUse or PostToolUseFailure hook. A write through mindbutter's tools
// gives the decision to attach its place in the transcript to. Any tool but mindbutter's own gives
// the push check its session, folder and transcript.
export function parsePostToolUseHook(stdin: string): PostToolUseOutcome {
  const input = parseJSON(stdin);
  const parsed = hookSchema.safeParse(input);

  if (!parsed.success) {
    return {
      kind: 'unreadable',
      message:
        'The hook input is not the JSON of a PostToolUse hook: it needs tool_name and tool_use_id.',
    };
  }

  const hook = parsed.data;
  const transcriptPath = hook.transcript_path ?? '';
  const written = WRITE_TOOLS.has(hook.tool_name) ? findWritten(hook.tool_response, 0) : undefined;

  return {
    kind: 'tool',
    event: hook.hook_event_name === 'PostToolUseFailure' ? 'PostToolUseFailure' : 'PostToolUse',
    attach:
      written === undefined || transcriptPath === ''
        ? null
        : { ...written, transcriptPath, toolUseID: hook.tool_use_id },
    check: buildPushCheck(hook),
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

// Looks through the tool's response for the decision ID and version, which a result may hold as a
// structured value, as text content that is JSON, or as a list of content blocks.
const MAX_DEPTH = 5;

function findWritten(
  value: unknown,
  depth: number,
): { decisionID: string; version: number } | undefined {
  if (depth > MAX_DEPTH) {
    return undefined;
  }

  if (typeof value === 'string') {
    return findWritten(parseJSON(value), depth + 1);
  }

  if (Array.isArray(value)) {
    return findInEach(value, depth);
  }

  if (!isRecord(value)) {
    return undefined;
  }

  if (typeof value['decisionID'] === 'string' && typeof value['version'] === 'number') {
    return { decisionID: value['decisionID'], version: value['version'] };
  }

  return findInEach(Object.values(value), depth);
}

function findInEach(
  values: readonly unknown[],
  depth: number,
): { decisionID: string; version: number } | undefined {
  for (const value of values) {
    const found = findWritten(value, depth + 1);

    if (found !== undefined) {
      return found;
    }
  }

  return undefined;
}

// A tool of mindbutter's own, under whatever name its server has.
const OWN_TOOL = /mindbutter_(?:decisions|pushes)_/u;

function buildPushCheck(hook: z.output<typeof hookSchema>): PushCheckCall | null {
  const sessionID = hook.session_id;
  const cwd = hook.cwd;
  const transcriptPath = hook.transcript_path;

  if (OWN_TOOL.test(hook.tool_name)) {
    return null;
  }

  if (
    sessionID === undefined ||
    sessionID === null ||
    sessionID === '' ||
    cwd === undefined ||
    cwd === null ||
    cwd === '' ||
    transcriptPath === undefined ||
    transcriptPath === null ||
    transcriptPath === ''
  ) {
    return null;
  }

  return { sessionID, cwd, transcriptPath, moment: 'tool', prompt: null };
}
