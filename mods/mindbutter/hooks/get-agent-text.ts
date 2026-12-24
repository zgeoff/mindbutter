import { collectContentTexts } from './collect-content-texts.ts';
import { MAX_AGENT_TEXT_CHARACTERS } from './constants.ts';
import { isRecord } from './is-record.ts';
import { parseJSON } from './parse-json.ts';
import { sliceTail } from './slice-tail.ts';

// The end of the text of the nearest message of the agent's before a message of the user's, or an
// empty string when there is none. Claude Code writes one row per content block, so rows that share
// a message id are read as one message.
export function getAgentText(agentRows: readonly string[], agentRowsBefore: number): string {
  const texts: string[] = [];
  let messageID: unknown;

  for (let index = agentRowsBefore - 1; index >= 0; index -= 1) {
    const row = parseAgentRow(agentRows[index] ?? '');

    if (row === null) {
      continue;
    }

    if (texts.length > 0 && (row.messageID === undefined || row.messageID !== messageID)) {
      break;
    }

    ({ messageID } = row);
    texts.unshift(row.text);
  }

  return sliceTail(texts.join('\n'), MAX_AGENT_TEXT_CHARACTERS);
}

interface AgentRow {
  readonly messageID: unknown;
  readonly text: string;
}

function parseAgentRow(line: string): AgentRow | null {
  const row = parseJSON(line);

  if (!isRecord(row) || row['type'] !== 'assistant' || row['isSidechain'] === true) {
    return null;
  }

  const message = row['message'];

  if (!isRecord(message)) {
    return null;
  }

  const text = collectContentTexts(message['content']).join('\n').trim();

  return text === '' ? null : { messageID: message['id'], text };
}
