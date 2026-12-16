// One line of a Claude Code transcript, for a message of the owner's.
export function buildOwnerLine(text: string): string {
  return `${JSON.stringify({ type: 'user', message: { role: 'user', content: text } })}\n`;
}
