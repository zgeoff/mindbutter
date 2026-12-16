// A record of a Claude Code transcript for a message of the agent's, with the given content blocks.
export function buildClaudeRecord(content: readonly unknown[]) {
  return { type: 'assistant', message: { role: 'assistant', content } };
}
