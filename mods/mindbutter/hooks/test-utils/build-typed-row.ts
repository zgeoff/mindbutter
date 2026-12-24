interface TypedRow {
  readonly uuid: string;
  readonly text: string;
  readonly promptId?: string;
  readonly promptSource?: 'queued' | 'typed';
}

// One row of a Claude Code transcript, for a message the user typed.
export function buildTypedRow(row: TypedRow): string {
  return JSON.stringify({
    type: 'user',
    isSidechain: false,
    uuid: row.uuid,
    promptId: row.promptId ?? `prompt-${row.uuid}`,
    promptSource: row.promptSource ?? 'typed',
    message: { role: 'user', content: row.text },
  });
}
