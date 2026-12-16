import { isRecord } from '@zgeoff/std';
import { z } from 'zod';

interface AttachSourceCall {
  readonly decisionID: string;
  readonly version: number;
  readonly transcriptPath: string;
  readonly toolUseID: string;
}

export type PostToolUseOutcome =
  | { readonly kind: 'attach'; readonly call: AttachSourceCall }
  | { readonly kind: 'skip'; readonly reason: string }
  | { readonly kind: 'unreadable'; readonly message: string };

// Only the write tools of the MCP server registered as `mindbutter`. Another server's tool of the
// same name, a plugin's included, must not attach its transcript as a source.
const WRITE_TOOLS: ReadonlySet<string> = new Set([
  'mcp__mindbutter__mindbutter_decisions_record',
  'mcp__mindbutter__mindbutter_decisions_correct',
  'mcp__mindbutter__mindbutter_decisions_retract',
]);

const hookSchema = z.object({
  tool_name: z.string(),
  tool_use_id: z.string().min(1),
  transcript_path: z.string().nullish(),
  tool_response: z.unknown(),
});

// Reads the JSON that a PostToolUse hook gets on stdin. A call to one of mindbutter's write tools
// gives the decision ID and version it returned, with the call's place in the transcript. Any other
// tool call is skipped, as is a write with no decision or with a null transcript path.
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

  if (!WRITE_TOOLS.has(parsed.data.tool_name)) {
    return { kind: 'skip', reason: "The tool is not one of mindbutter's write tools." };
  }

  const written = findWritten(parsed.data.tool_response, 0);

  if (written === undefined) {
    return { kind: 'skip', reason: 'The write returned no decision ID and version.' };
  }

  const transcriptPath = parsed.data.transcript_path;

  if (transcriptPath === null || transcriptPath === undefined || transcriptPath === '') {
    return {
      kind: 'skip',
      reason: 'The hook gave no transcript path, so the write has no transcript link.',
    };
  }

  return {
    kind: 'attach',
    call: {
      ...written,
      transcriptPath,
      toolUseID: parsed.data.tool_use_id,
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
