// One row of a Claude Code transcript, for a text block of a message of the agent's.
export function buildAgentRow(text: string, messageID = 'msg-1'): string {
  return JSON.stringify({
    type: 'assistant',
    isSidechain: false,
    message: { id: messageID, role: 'assistant', content: [{ type: 'text', text }] },
  });
}
