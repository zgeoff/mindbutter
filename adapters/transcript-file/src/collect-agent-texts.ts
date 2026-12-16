import { isRecord } from '@zgeoff/std';
import { collectContentTexts } from './collect-content-texts.ts';

// The text in one line of a transcript, as the agent wrote it: each message of the agent's, and the
// strings of each tool input. A line in neither tool's format gives nothing.
export function collectAgentTexts(line: unknown): string[] {
  if (!isRecord(line)) {
    return [];
  }

  if (line['type'] === 'assistant') {
    return collectClaudeTexts(line['message']);
  }

  if (line['type'] === 'response_item') {
    return collectCodexTexts(line['payload']);
  }

  return [];
}

function collectClaudeTexts(message: unknown): string[] {
  if (!isRecord(message) || !Array.isArray(message['content'])) {
    return [];
  }

  return message['content'].flatMap((block: unknown) => {
    if (!isRecord(block)) {
      return [];
    }

    if (block['type'] === 'text' && typeof block['text'] === 'string') {
      return [block['text']];
    }

    if (block['type'] === 'tool_use' && !isOwnTool(block['name'])) {
      return collectInputText(block['input']);
    }

    return [];
  });
}

// Every tool of mindbutter's own: its inputs hold the decisions that a push is about, so reading
// them would push a decision that an agent has just recorded.
const OWN_TOOL = /mindbutter/iu;

function isOwnTool(name: unknown): boolean {
  return typeof name === 'string' && OWN_TOOL.test(name);
}

// One text for each string in a tool's input, so words in two strings never make a phrase together.
// None for an input that runs mindbutter's own CLI, as an agent without the MCP tools records a
// decision. The command ends the name: a path such as `/repo/mindbutter decisions.md` is no command.
const OWN_COMMAND = /\bmindbutter\s+(?:decisions|pushes)(?=\s|$)/u;

function collectInputText(input: unknown): string[] {
  const strings = collectStrings(input, 0);
  const commands = [...strings, ...collectArgvLines(input, 0)];

  return commands.some((text) => OWN_COMMAND.test(text)) ? [] : strings;
}

const MAX_DEPTH = 6;

function collectStrings(value: unknown, depth: number): string[] {
  if (typeof value === 'string') {
    return [value];
  }

  if (depth >= MAX_DEPTH) {
    return [];
  }

  if (Array.isArray(value)) {
    return value.flatMap((item: unknown) => collectStrings(item, depth + 1));
  }

  if (isRecord(value)) {
    return Object.values(value).flatMap((item) => collectStrings(item, depth + 1));
  }

  return [];
}

// Each array of strings in the input as one line, as Codex's shell tool takes its command as an
// argv array such as `["mindbutter", "decisions", "record"]`.
function collectArgvLines(value: unknown, depth: number): string[] {
  if (depth >= MAX_DEPTH) {
    return [];
  }

  if (Array.isArray(value)) {
    const own = value.every((item: unknown) => typeof item === 'string') ? [value.join(' ')] : [];

    return [...own, ...value.flatMap((item: unknown) => collectArgvLines(item, depth + 1))];
  }

  if (isRecord(value)) {
    return Object.values(value).flatMap((item) => collectArgvLines(item, depth + 1));
  }

  return [];
}

function collectCodexTexts(payload: unknown): string[] {
  if (!isRecord(payload)) {
    return [];
  }

  if (payload['type'] === 'message' && payload['role'] === 'assistant') {
    return collectContentTexts(payload['content']);
  }

  if (payload['type'] === 'function_call' && !isOwnTool(payload['name'])) {
    return collectInputText(parseArguments(payload['arguments']));
  }

  if (payload['type'] === 'custom_tool_call' && !isOwnTool(payload['name'])) {
    return collectInputText(payload['input']);
  }

  return [];
}

// Codex sends a call's arguments as JSON text.
function parseArguments(argumentsText: unknown): unknown {
  if (typeof argumentsText !== 'string') {
    return argumentsText;
  }

  try {
    const parsed: unknown = JSON.parse(argumentsText);

    return parsed;
  } catch {
    return argumentsText;
  }
}
