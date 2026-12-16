// One line of a Claude Code transcript, for a message of the agent's with one text block.
export function buildAssistantLine(text: string): string {
  return `${JSON.stringify({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text }] } })}\n`;
}
