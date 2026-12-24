import { collectContentTexts } from './collect-content-texts.ts';
import { isRecord } from './is-record.ts';
import { parseJSON } from './parse-json.ts';
import type { TypedMessage } from './types.ts';

interface CollectedTranscript {
  readonly messages: readonly TypedMessage[];

  // the agent's rows, unparsed until a short reply needs one
  readonly agentRows: readonly string[];
}

export function collectTypedMessages(lines: readonly string[]): CollectedTranscript {
  const messages: TypedMessage[] = [];
  const agentRows: string[] = [];

  const seen = new Set<string>();

  for (const line of lines) {
    if (!line.includes('"promptSource"')) {
      agentRows.push(line);
      continue;
    }

    const row = parseJSON(line);

    if (!isRecord(row)) {
      continue;
    }

    if (row['type'] === 'assistant') {
      agentRows.push(line);
      continue;
    }

    const message = parseTypedRow(row);

    // an entry's ID names one entry, in the list, its saved line and the log
    if (message === null || seen.has(message.key) || seen.has(message.id)) {
      continue;
    }

    seen.add(message.key).add(message.id);
    messages.push({ id: message.id, text: message.text, agentRowsBefore: agentRows.length });
  }

  return { messages, agentRows };
}

interface TypedRow {
  readonly id: string;
  readonly key: string;
  readonly text: string;
}

function parseTypedRow(row: Readonly<Record<string, unknown>>): TypedRow | null {
  const uuid = row['uuid'];
  const promptId = row['promptId'];
  const promptSource = row['promptSource'];
  const message = row['message'];

  const isTyped =
    row['type'] === 'user' &&
    (promptSource === 'typed' || promptSource === 'queued') &&
    row['isSidechain'] !== true &&
    row['isMeta'] !== true &&
    row['isCompactSummary'] !== true;

  if (!isTyped || typeof uuid !== 'string' || !isRecord(message)) {
    return null;
  }

  const content = message['content'];

  if (
    Array.isArray(content) &&
    content.some((block: unknown) => isRecord(block) && block['type'] === 'tool_result')
  ) {
    return null;
  }

  const text = collectContentTexts(content)
    .join('\n')
    .replaceAll(/<system-reminder>[\s\S]*?<\/system-reminder>/gu, '')
    .trim();

  if (text === '' || text.startsWith('<') || text.startsWith('[Request interrupted')) {
    return null;
  }

  // Claude Code can write one message twice under a new uuid, and two messages can share a promptId
  const key = typeof promptId === 'string' ? JSON.stringify([promptId, text]) : uuid;

  return { id: uuid, key, text };
}
